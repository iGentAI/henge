// The compiler, run through stage0, compiles itself; the result, run on the machine,
// compiles itself; and again. All generations must produce identical code.
import assert from 'node:assert/strict';
import { chapters, toList } from '../boot/run0.js';
import { encode } from '../host/codepage.js';
import { buildImage, boot, readText } from './lib.mjs';
const files = chapters().slice(0, 7);
let t = performance.now();
const { world, mem, E } = buildImage(files, 'generation_main');
const first = E.fingerprints(world);
E.embed_sources(toList(files.map((c) => [c.name, encode(c.text)])));
console.log(`generation 1 (stage0): ${first.split('\n').length - 1} definitions, ${E.MEM[22] - 0x4000} words of code, ${(performance.now() - t).toFixed(0)} ms`);
const m = boot(mem);
for (let gen = 2; gen <= 3; gen++) {
  t = performance.now(); const i0 = m.icount;
  m.run(5e10);
  assert.ok(m.halted, 'still running');
  const got = readText(m, m.M[64]);
  if (got.startsWith('ERROR')) { console.log(got); process.exit(1); }
  if (got !== first) { const a = first.split('\n'), b = got.split('\n'); let shown = 0; a.forEach((l, i) => { if (l !== b[i] && shown++ < 12) console.log('expected', l, ' got', b[i]); }); }
  assert.equal(got, first, `generation ${gen} differs`);
  console.log(`generation ${gen} (machine): identical, ${((m.icount - i0) / 1e6).toFixed(0)}M instructions, ${(performance.now() - t).toFixed(0)} ms, ${m.M[25]} collections`);
}
console.log('fixpoint reached');
