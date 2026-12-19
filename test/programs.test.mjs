// The same programs, through stage0 (JavaScript) and through the real compiler on the machine.
import assert from 'node:assert/strict';
import { load, chapters } from '../boot/run0.js';
import { buildImage, boot, extraChapter, readText } from './lib.mjs';
const prelude = chapters().filter((c) => c.name === 'prelude'), runtime = chapters().filter((c) => c.name === 'runtime');
const test = extraChapter('./programs.sn');
const { env } = load([...prelude, test]);
const expected = env.run_programs();
const { mem } = buildImage([...runtime, ...prelude, test], 'test_main');
for (const jit of [false, true]) {
  const m = boot(mem, { jit });
  const t = performance.now();
  m.run(2e9);
  assert.ok(m.halted, 'machine did not halt');
  const got = readText(m, m.M[64]);
  const a = expected.split('\n'), b = got.split('\n');
  a.forEach((l, i) => { if (l !== b[i]) console.log('EXPECTED', l, '\nGOT     ', b[i]); });
  assert.equal(got, expected);
  console.log(`programs: ${a.length - 1} agree on the machine (${jit ? 'jit' : 'interpreter'}), ${(m.icount / 1e6).toFixed(1)}M instructions, ${m.M[25]} collections, ${(performance.now() - t).toFixed(0)} ms`);
}
