// Light against the instruction set: random instructions, one day each.
import assert from 'node:assert/strict';
import { chapters } from '../boot/run0.js';
import { readText } from '../host/door.js';
import { buildImage, boot, extraChapter } from './lib.mjs';
const list = [...chapters().filter((c) => !/90-henge/.test(c.file)), extraChapter('./light.sn')];
const { mem } = buildImage(list, 'light_main', true, []);
const m = boot(mem);
const t = performance.now(); m.run(2e11); assert.ok(m.halted, 'still running at ' + m.icount);
const got = readText(m, m.M[65]);
console.log(got, '\n' + (m.icount / 1e6).toFixed(0) + 'M instructions,', (performance.now() - t).toFixed(0), 'ms');
assert.ok(/^bad 0, days 3000,/m.test(got) && !/FAILED/.test(got), got);
console.log('light: agrees with the instruction set');
