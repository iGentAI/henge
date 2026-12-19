// Drives the frame loop without a browser: events in, pictures out.
import assert from 'node:assert/strict';
import { chapters } from '../boot/run0.js';
import { buildImage, boot, extraChapter } from './lib.mjs';
import { savePicture } from './png.mjs';
const pick = (n) => chapters().filter((c) => c.name === n);
const { mem } = buildImage([...pick('runtime'), ...pick('prelude'), ...pick('door'), ...pick('ink'), ...pick('letters'), ...pick('plain'), extraChapter('./plain.sn')], 'plain_main');
mem[70] = 1200; mem[71] = 800; mem[72] = 256;
const m = boot(mem);
const events = [[], [[1, 600, 300, 0]], [[4, 600, 300, -240]], [[4, 600, 300, -240]], [[2, 600, 300, 0]], [[1, 500, 340, 0]], [[3, 500, 340, 0]], [], []];
let time = 0, frames = 0;
for (const es of [...events, ...Array(40).fill([])]) {
  m.run(2e9); assert.ok(m.halted, 'frame did not finish');
  assert.ok(m.M[64] === 1 || m.M[64] === 2, 'request ' + m.M[64]);
  if (frames === 3 && process.argv[2]) savePicture(m, process.argv[2]);
  time += 16; m.M[73] = time; m.M[80] = es.length; es.forEach((e, i) => m.M.set(e, 128 + 4 * i)); frames++;
}
assert.equal(m.M[64], 2, 'should be at rest');
console.log('plain:', frames, 'frames,', (m.icount / 1e6 / frames).toFixed(1) + 'M instructions each');
