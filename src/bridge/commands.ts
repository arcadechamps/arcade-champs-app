// Implements: Art. VI.3. App->page scripts are fixed templates around a validated JSON message.
import type { AppMessage } from './messages';

/** Make JSON safe to embed in a JS statement: no raw line separators, no closing script tag. */
export function safeJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
    .replace(/</g, '\\u003c');
}

export function buildCommandScript(message: AppMessage): string {
  return `window.__AC&&window.__AC.receive(${safeJson(message)});true;`;
}
