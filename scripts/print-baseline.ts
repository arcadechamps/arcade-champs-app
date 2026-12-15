// Prints a snippet to paste into Chrome DevTools (remote debugging) on the page /game-frame.html?... so the
// same measurements the app takes can be taken in the phone's normal browser (the control, Art. III.3).
// Usage: npx tsx scripts/print-baseline.ts
import { buildShim } from '../src/bridge/shim';

const prelude = 'window.__acLog=[];window.ReactNativeWebView={postMessage:function(s){window.__acLog.push(s)}};';
process.stdout.write(prelude + '\n' + buildShim({ mode: 'frame', metrics: true }) + '\n');
process.stderr.write('\nAfter the run, in the DevTools console: copy(JSON.stringify(window.__acLog))\nSave the clipboard to a .json file, then: npx tsx scripts/baseline-summary.ts <file.json> [nativeFps]\n');
