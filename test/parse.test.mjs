// Parse every chapter with the Sarsen parser (running through stage0).
import { load, chapters, compilerChapters, fromList } from '../boot/run0.js';
import { encode } from '../host/codepage.js';
const cs = compilerChapters();
const t0 = performance.now();
const { env: E } = load(cs);
console.log('stage0 translated', cs.length, 'chapters in', (performance.now() - t0).toFixed(0), 'ms');
let n = 0, t1 = performance.now();
// a chapter is known by its name, without its number: two of one name would be taken for each other
const names = chapters().map((c) => c.name), twice = names.filter((n, i) => names.indexOf(n) !== i); if (twice.length) { console.log('two chapters of one name:', twice.join(', ')); process.exit(1); }
for (const c of chapters().filter((c) => c.file.endsWith('.sn'))) {       // the rest is text
  for (const d of fromList(E.split_definitions(encode(c.text)))) {
    try { E.parse_decl(d); n++; } catch (e) { console.log(c.name, e.f0 || e, '\n' + d.slice(0, 200), '\nat', d.substr(E.error_span.v >>> 16, 40)); process.exit(1); }
  }
}
console.log('parsed', n, 'definitions in', (performance.now() - t1).toFixed(0), 'ms');
