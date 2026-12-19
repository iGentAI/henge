// The collector, with its heap in small pieces.
import assert from 'node:assert/strict';
import { chapters } from '../boot/run0.js';
import { buildImage, boot, extraChapter, readText, decode } from './lib.mjs';
const pick = (n) => chapters().filter((c) => c.name === n);
const { mem } = buildImage([...pick('runtime'), ...pick('prelude'), extraChapter('./memory.sn')], 'memory_main');
const m = boot(mem), t = performance.now(); m.run(6e10); assert.ok(m.halted, 'still running');
const got = decode(readText(m, m.M[65]));
console.log(`memory: ${got}, ${(m.icount / 1e6).toFixed(0)}M instructions, ${(performance.now() - t).toFixed(0)} ms`);
assert.match(got, /^wrong 0,/); const links = +/links (-?\d+)/.exec(got)[1]; assert.ok(links > 0 && links < 400, `the large heap is a chain of ${links} blocks`); assert.match(got, /, and [1-9]/, 'the small heap is a chain as well'); assert.ok(+/collections (\d+)/.exec(got)[1] >= 10, 'too few collections to test anything'); assert.ok(+/lent (\d+)/.exec(got)[1] > 100, 'the way out was not needed, so it was not tested');

// things that last among many that do not
{
  const { mem } = buildImage([...pick('runtime'), ...pick('prelude'), extraChapter('./memory.sn')], 'gaps_main'), m = boot(mem);
  m.run(2e10); assert.ok(m.halted, 'the collector is lost among small gaps');
  const got = decode(readText(m, m.M[65])); console.log(`memory, small gaps: ${got}, ${(m.icount / 1e6).toFixed(0)}M instructions`);
  assert.match(got, /^sound, /); assert.ok(+/(\d+) coll/.exec(got)[1] < 30, 'too many collections for so little');
}

// large, middling and small things together
{
  const { mem } = buildImage([...pick('runtime'), ...pick('prelude'), extraChapter('./memory.sn')], 'mixed_main'), m = boot(mem);
  m.run(4e10); assert.ok(m.halted, 'the collector is lost among things of all sizes');
  const got = decode(readText(m, m.M[65])); console.log(`memory, all sizes: ${got}, ${(m.icount / 1e6).toFixed(0)}M instructions`);
  assert.match(got, /^sound, \d+ collections; sound, /);
}
