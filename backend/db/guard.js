#!/usr/bin/env node
/*
 * Migration guard for the shared Supabase project (owner: Hamza).
 * The website and the app share one database. Mobile migrations may only create, change or remove objects in
 * the `mobile` schema. Everything else is refused, unless the file is approved in backend/db/SHARED_CHANGES.md.
 *
 * Default-deny for top-level statements: an unknown statement kind is an error.
 * Function and cron bodies ($$ ... $$) are scanned too, for writes outside `mobile`.
 *
 * Usage: node backend/db/guard.js [migrations-dir]   (exit 1 on any violation)
 * Tests: src/build/backendGuard.test.ts
 */
'use strict';

const OWN = 'mobile';

/** Splits SQL into code with literals replaced, plus the literals and dollar bodies it removed. */
function tokenize(sql) {
  let out = '';
  const strings = [];
  const bodies = [];
  let i = 0;
  const n = sql.length;
  while (i < n) {
    const c = sql[i];
    const next = sql[i + 1];
    if (c === '-' && next === '-') {
      while (i < n && sql[i] !== '\n') i++;
      out += ' ';
      continue;
    }
    if (c === '/' && next === '*') {
      const end = sql.indexOf('*/', i + 2);
      i = end === -1 ? n : end + 2;
      out += ' ';
      continue;
    }
    if (c === "'") {
      let j = i + 1;
      let val = '';
      while (j < n) {
        if (sql[j] === "'" && sql[j + 1] === "'") { val += "'"; j += 2; continue; }
        if (sql[j] === "'") break;
        val += sql[j];
        j++;
      }
      strings.push(val);
      out += `'S${strings.length - 1}'`;
      i = j + 1;
      continue;
    }
    if (c === '$') {
      const m = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(sql.slice(i));
      if (m) {
        const tag = m[0];
        const end = sql.indexOf(tag, i + tag.length);
        const body = end === -1 ? sql.slice(i + tag.length) : sql.slice(i + tag.length, end);
        bodies.push(body);
        out += ` $B${bodies.length - 1}$ `;
        i = end === -1 ? n : end + tag.length;
        continue;
      }
    }
    out += c;
    i++;
  }
  return { code: out, strings, bodies };
}

const clean = (name) => name.replace(/"/g, '').toLowerCase();
const isOwn = (name) => clean(name).startsWith(OWN + '.');
const NAME = '((?:"[^"]+"|[a-z_][a-z0-9_$]*)(?:\\.(?:"[^"]+"|[a-z_][a-z0-9_$]*))?)';

/** Statement rules: [pattern, capture index of the object that must be in `mobile`] or a special check. */
const RULES = [
  [/^(begin|commit|start transaction)\b/, null],
  [/^set\s+(local\s+)?(search_path|statement_timeout|lock_timeout|client_min_messages)\b/, null],
  [/^select\b/, 'select'],
  [new RegExp('^create\\s+schema\\s+(?:if\\s+not\\s+exists\\s+)?' + NAME), 'schema'],
  [new RegExp('^(?:create(?:\\s+or\\s+replace)?|alter|drop)\\s+(?:materialized\\s+view|table|view|type|function|procedure|sequence|domain|aggregate)\\s+(?:if\\s+(?:not\\s+)?exists\\s+)?(?:only\\s+)?' + NAME), 1],
  [new RegExp('^create\\s+(?:unique\\s+)?index\\s+(?:concurrently\\s+)?(?:if\\s+not\\s+exists\\s+)?(?:' + NAME + '\\s+)?on\\s+(?:only\\s+)?' + NAME), 2],
  [new RegExp('^drop\\s+index\\s+(?:concurrently\\s+)?(?:if\\s+exists\\s+)?' + NAME), 1],
  [new RegExp('^(?:create(?:\\s+or\\s+replace)?|drop)\\s+(?:constraint\\s+)?trigger\\s+(?:if\\s+exists\\s+)?' + NAME + '[\\s\\S]*?\\bon\\s+' + NAME), 2],
  [new RegExp('^(?:create|alter|drop)\\s+policy\\s+(?:if\\s+exists\\s+)?' + NAME + '\\s+on\\s+' + NAME), 2],
  [new RegExp('^comment\\s+on\\s+(?:table|column|type|function|view|index|sequence|schema|trigger|policy)\\s+' + NAME), 'comment'],
  [new RegExp('^insert\\s+into\\s+' + NAME), 1],
  [new RegExp('^update\\s+(?:only\\s+)?' + NAME), 1],
  [new RegExp('^delete\\s+from\\s+(?:only\\s+)?' + NAME), 1],
  [new RegExp('^truncate\\s+(?:table\\s+)?(?:only\\s+)?' + NAME), 1],
  [/^(grant|revoke)\b/, 'privilege'],
  [/^alter\s+default\s+privileges\b/, 'defaults'],
];

function checkComment(code) {
  const m = new RegExp('^comment\\s+on\\s+(table|column|type|function|view|index|sequence|schema|trigger|policy)\\s+' + NAME + '(?:\\s+on\\s+' + NAME + ')?').exec(code);
  if (!m) return false;
  if (m[1] === 'schema') return clean(m[2]) === OWN;
  if (m[3]) return isOwn(m[3]);
  return isOwn(m[2]);
}

function checkPrivilege(code) {
  const m = /\bon\s+(all\s+(?:tables|sequences|functions|routines)\s+in\s+schema|schema|table|sequence|function|routine|type)?\s*((?:"[^"]+"|[a-z_][a-z0-9_$]*)(?:\.(?:"[^"]+"|[a-z_][a-z0-9_$]*))?)/.exec(code);
  if (!m) return false;
  const kind = m[1] || 'table';
  if (/schema$/.test(kind)) return clean(m[2]) === OWN;
  return isOwn(m[2]);
}

function checkCron(code, strings) {
  const errors = [];
  const re = /\bcron\.(schedule|unschedule|alter_job|schedule_in_database)\s*\(\s*'[sS](\d+)'/g;
  let m;
  while ((m = re.exec(code))) {
    const jobName = strings[Number(m[2])] || '';
    if (!jobName.startsWith(OWN + '_')) errors.push(`cron job "${jobName}" must be named ${OWN}_*`);
  }
  if (/\bcron\.\w+\s*\(\s*\d/.test(code)) errors.push('cron calls must use a named job (mobile_*)');
  return errors;
}

/** Deny-list scan for bodies: writes or DDL outside mobile, dynamic SQL. */
function checkBody(body, depth) {
  const t = tokenize(body);
  const code = t.code.toLowerCase().replace(/\s+/g, ' ');
  const errors = [];
  const write = new RegExp('\\b(insert\\s+into|(?<!for\\s)(?<!key\\s)(?<!do\\s)update(?:\\s+only)?|delete\\s+from(?:\\s+only)?|truncate(?:\\s+table)?(?:\\s+only)?|alter\\s+table(?:\\s+if\\s+exists)?(?:\\s+only)?|drop\\s+(?:table|function|view|type|trigger|policy|index|schema)(?:\\s+if\\s+exists)?|create(?:\\s+or\\s+replace)?\\s+(?:table|function|view|type|policy|index))\\s+' + NAME, 'g');
  let m;
  while ((m = write.exec(code))) {
    const target = m[2];
    if (/^(set|from|for|on|as|returns|of)$/.test(target)) continue;
    if (!isOwn(target) && !/^(new|old)$/.test(target)) errors.push(`body writes to ${target}`);
  }
  if (/\bexecute\s+(?!function\b|procedure\b)/.test(code)) errors.push('dynamic SQL (EXECUTE) in a body cannot be checked');
  errors.push(...checkCron(code, t.strings));
  if (depth < 3) t.bodies.forEach((b) => errors.push(...checkBody(b, depth + 1)));
  return errors;
}

function checkStatement(stmt, strings) {
  const code = stmt.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!code) return [];
  for (const [re, how] of RULES) {
    const m = re.exec(code);
    if (!m) continue;
    let okay = true;
    const errors = [];
    if (how === null) okay = true;
    else if (how === 'select') errors.push(...checkCron(code, strings));
    else if (how === 'schema') okay = clean(m[1]) === OWN;
    else if (how === 'comment') okay = checkComment(code);
    else if (how === 'privilege') okay = checkPrivilege(code);
    else if (how === 'defaults') okay = /^alter default privileges (for role \w+ )?in schema mobile\b/.test(code);
    else okay = isOwn(m[how]);
    if (/^drop\s+schema\b/.test(code)) okay = false;
    if (!okay) errors.push('outside the mobile schema');
    return errors;
  }
  return ['statement kind not allowed in mobile migrations'];
}

/** Returns a list of error strings; empty when the SQL only touches the mobile schema. */
function checkSql(sql) {
  const t = tokenize(sql);
  const errors = [];
  for (const raw of t.code.split(';')) {
    const stmt = raw.trim();
    if (!stmt) continue;
    const short = stmt.replace(/\s+/g, ' ').slice(0, 120);
    for (const e of checkStatement(stmt, t.strings)) errors.push(`${e}: ${short}`);
    const used = [...stmt.matchAll(/\$B(\d+)\$/g)].map((x) => Number(x[1]));
    for (const b of used) for (const e of checkBody(t.bodies[b], 0)) errors.push(`${e}: ${short}`);
  }
  return errors;
}

function approvedFiles(dir) {
  const fs = require('node:fs');
  const path = require('node:path');
  const file = path.join(dir, '..', 'SHARED_CHANGES.md');
  if (!fs.existsSync(file)) return new Set();
  const approved = new Set();
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = /^\|\s*`([^`]+\.sql)`\s*\|.*\|\s*approved-by:\s*\S+/.exec(line);
    if (m) approved.add(m[1]);
  }
  return approved;
}

function main() {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = process.argv[2] || path.join(__dirname, 'migrations');
  const approved = approvedFiles(dir);
  let failed = 0;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) {
    if (!/^\d{4}_[a-z0-9_]+\.sql$/.test(f)) {
      console.error(`${f}: file name must look like 0001_name.sql`);
      failed++;
      continue;
    }
    const errors = checkSql(fs.readFileSync(path.join(dir, f), 'utf8'));
    if (errors.length && approved.has(f)) {
      console.warn(`${f}: touches shared objects, approved in SHARED_CHANGES.md`);
      continue;
    }
    for (const e of errors) console.error(`${f}: ${e}`);
    failed += errors.length;
  }
  if (failed) {
    console.error(`guard: ${failed} problem(s). Mobile migrations may only touch the mobile schema.`);
    process.exit(1);
  }
  console.log('guard: ok');
}

module.exports = { checkSql, tokenize };
if (require.main === module) main();
