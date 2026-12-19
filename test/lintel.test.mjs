// The proof kernel and the theorems.
import assert from 'node:assert/strict';
import { chapters } from '../boot/run0.js';
import { readText } from '../host/door.js';
import { buildImage, boot, extraChapter } from './lib.mjs';
const { mem } = buildImage([...chapters().filter((c) => !/90-henge/.test(c.file)), extraChapter('./lintel.sn')], 'lintel_main', true, ['theorems', 'certainty']);
const m = boot(mem), t = performance.now();
for (;;) { m.run(2e10); assert.ok(m.halted, 'this takes too long'); if (m.M[64] !== 13) break; console.log(readText(m, m.M[65])); }
const got = readText(m, m.M[65]);
console.log(got, '\n' + (m.icount / 1e6).toFixed(0) + 'M instructions,', (performance.now() - t).toFixed(0), 'ms');
assert.ok(!/FAILED/.test(got) && /unsound requests refused/.test(got));
