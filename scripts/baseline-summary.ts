// Turns the browser control log into the same summary the app shows.
// Usage: npx tsx scripts/baseline-summary.ts evidence/phone-a/tetris-control-1.json [nativeFps]
import { readFileSync } from 'node:fs';
import { parsePageMessage } from '../src/bridge/messages';
import { evaluatePassMarks, summarise } from '../src/metrics/stats';

const file = process.argv[2];
const nativeFps = Number(process.argv[3] ?? 60);
if (!file) {
  console.error('Usage: baseline-summary.ts <log.json> [nativeFps]');
  process.exit(1);
}
const lines: string[] = JSON.parse(readFileSync(file, 'utf8'));
const fps: number[] = [];
const maxGaps: number[] = [];
const inputDelays: number[] = [];
let rejected = 0;
for (const line of lines) {
  const r = parsePageMessage(line);
  if (!r.ok) { rejected++; continue; }
  if (r.message.type === 'metrics:frame') { fps.push(r.message.payload.fps); maxGaps.push(r.message.payload.maxGapMs); }
  if (r.message.type === 'metrics:input') inputDelays.push(r.message.payload.delayMs);
}
const summary = summarise({ fps, maxGaps, inputDelays, batteryStart: null, batteryEnd: null });
console.log(JSON.stringify({ samples: fps.length, inputSamples: inputDelays.length, rejected, summary }, null, 2));
for (const m of evaluatePassMarks(summary, { nativeFps, tapToReadyMs: null }, { inputSamples: inputDelays.length, frameSamples: fps.length })) {
  console.log(`${m.id} ${m.label}: ${m.status} (${m.detail})`);
}
