// Draws a specimen sheet on the machine and saves it; checks the drawing is deterministic across engines.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chapters } from '../boot/run0.js';
import { buildImage, boot, extraChapter } from './lib.mjs';
import { savePicture } from './png.mjs';
const pick = (n) => chapters().filter((c) => c.name === n);
const { mem } = buildImage([...pick('runtime'), ...pick('prelude'), ...pick('ink'), ...pick('letters'), extraChapter('./ink.sn')], 'ink_main');
mem[70] = 1100; mem[71] = 660;
const digest = [];
for (const jit of [true, false]) {
  const m = boot(mem, { jit });
  const t = performance.now(); m.run(3e9); assert.ok(m.halted);
  console.log(jit ? 'jit' : 'interpreter', (m.icount / 1e6).toFixed(1) + 'M instructions', (performance.now() - t).toFixed(0) + ' ms', m.M[64] === 1 ? 'drawn' : 'FAILED');
  digest.push(createHash('sha256').update(m.bytes.subarray(0xE00000 * 4, (0xE00000 + 1100 * 660) * 4)).digest('hex'));
  if (jit && process.argv[2]) savePicture(m, process.argv[2]);
}
assert.equal(digest[0], digest[1]);
console.log('ink: both engines draw the same pixels');
