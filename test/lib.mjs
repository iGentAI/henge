// Shared test helpers: build an image with the Sarsen compiler through stage0, run it.
import { readFileSync } from 'node:fs';
import { load, compilerChapters, toList } from '../boot/run0.js';
import { encode, decode } from '../host/codepage.js';
import { Machine } from '../host/machine.js';

export const readText = (m, p) => { const a = p & 0xffffff, h = m.M[a], n = ((h >>> 10) << 2) - ((h >>> 8) & 3); return String.fromCharCode(...m.bytes.subarray((a + 1) * 4, (a + 1) * 4 + n)); };
export const extraChapter = (file) => ({ name: 'test', file, text: readFileSync(new URL(file, import.meta.url), 'utf8') });

let compiler = null;
export function getCompiler() { if (!compiler) compiler = load(compilerChapters()).env; return compiler; }

// `needed`: compute only the top-level values that `main` can ask for, and all those of the runtime
// (on which compiled code relies unasked) and of the chapters named here; not for instance all theorems
export function buildImage(list, main, withSources = false, needed = null) {
  const E = getCompiler(); E.only_needed.v = toList(needed ? ['runtime', ...needed] : []);
  E.MEM.fill(0);
  E.id_counter.v = 0;
  const texts = toList(list.map((c) => [c.name, encode(c.text)]));
  try { const world = E.build_image(texts, main); if (withSources) E.embed_sources(texts); return { world, mem: E.MEM, E }; } catch (e) { if (e.t === 0 && typeof e.f0 === 'string') throw new Error(E.explain(e.f0)); throw e; }
}
export function boot(mem, options) { const m = new Machine(options); m.M.set(mem); return m; }
export { decode };
