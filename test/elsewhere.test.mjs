// Without a browser: the program in C that stands at the head of the finished file is taken out of it, as
// the file says how, compiled, and given the file. Then the same is done in it and in the machine that
// browsers get: every answer, every picture, and in the end every word of memory has to be the same. What
// the program keeps is a file like the first, and goes on from there in both.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CODEPAGE } from '../host/codepage.js';
import { answers, readText } from '../host/door.js';
import { fromBase64, inflate, unpackPages } from '../host/image.js';
import { Machine } from '../host/machine.js';

const cc = ['cc', 'gcc', 'clang'].find((c) => !spawnSync(c, ['--version']).error);
if (!cc) { console.log('elsewhere: skipped, because there is no C compiler here'); process.exit(process.env.CI ? 1 : 0); }
const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '../dist/henge.html'), at = mkdtempSync(path.join(tmpdir(), 'henge-')), t0 = performance.now();

// by the very lines that the file gives
const html = readFileSync(FILE, 'utf8'), told = /^ *(sed -n .*)\n *(cc .*)\n *(\.\/henge henge\.html)$/m.exec(html); assert.ok(told, 'the file does not say how');
execFileSync('cp', [FILE, path.join(at, 'henge.html')]); execFileSync('sh', ['-c', told[1]], { cwd: at });
const program = readFileSync(path.join(at, 'henge.c'), 'utf8'); assert.match(program, /^\/\/ HENGE BEGINS\n[^]*\n\/\/ HENGE ENDS\n$/); assert.equal(program, readFileSync(new URL('../host/henge.c', import.meta.url), 'utf8').replace(/\n*$/, '\n'));
assert.equal(/signs\[\] = "(.*)";/.exec(program)[1], CODEPAGE.join(''), 'the signs are those of the code page');
const warned = spawnSync(cc, ['-O2', '-std=c99', '-Wall', '-Wextra', '-pedantic', '-o', 'strict', 'henge.c'], { cwd: at, encoding: 'utf8' }); assert.equal(warned.status, 0, warned.stderr); assert.equal(warned.stderr, '', 'no compiler has anything to say against it');
execFileSync('sh', ['-c', told[2].replace(/^cc/, cc)], { cwd: at });
const talk = (file, lines) => { const r = spawnSync('./henge', [file], { cwd: at, input: lines.join('\n') + '\n', encoding: 'utf8', maxBuffer: 1 << 28 }); assert.equal(r.status, 0, r.stdout + r.stderr); return r.stdout; };

// the machine of the browser, given nothing but such a file
const CLOCK = 1797000000;
async function read(name) {
  const text = readFileSync(path.join(at, name), 'utf8'), m = new Machine(), took = (id) => new RegExp(`<script[^>]*id="${id}"[^>]*>([^<]*)`).exec(text)[1];
  unpackPages(await inflate(fromBase64(took('image'))), m.M); const state = JSON.parse(took('state')); state.registers.forEach((v, i) => { m.R[i] = v; }); m.pc = state.pc; m.halted = true; return m;
}
async function open(name) {
  const m = await read(name), w = { m, said: [], time: 0, wide: 1280, high: 800 };
  w.next = (events = []) => {
    w.time += 16; for (const [a, words] of answers({ time: w.time, clock: CLOCK, zone: 0, w: w.wide, h: w.high, scale: 256, events })) m.M.set(words, a);
    for (;;) { m.run(4e11); assert.ok(m.halted); const what = m.M[64]; if (what === 1 || what === 2) return what; if (what === 3) m.invalidate(m.M[65], m.M[66]); else if ([11, 12, 13].includes(what)) w.said.push(readText(m, m.M[65])); else if ([7, 8, 14, 17].includes(what)) m.M.fill(0, 65, 70); else if (what === 18) m.M[65] = 3; else assert.notEqual(what, 5); }
  };
  w.say = (t) => w.next([{ say: t }]); w.next([[7, 0, 0, 0]]); return w;
}
const points = (w) => { const n = w.wide * w.high, b = Buffer.alloc(n * 3), M = w.m.M; for (let i = 0; i < n; i++) { const c = M[0xE00000 + i]; b[3 * i] = c; b[3 * i + 1] = c >> 8; b[3 * i + 2] = c >> 16; } return b; };
const same_picture = (w, name) => { const f = readFileSync(path.join(at, name)), head = `P6 ${w.wide} ${w.high} 255\n`; assert.equal(f.subarray(0, head.length).toString(), head); assert.ok(f.subarray(head.length).equals(points(w)), `${name} is another picture`); };
// how many words of memory and registers are not the same in two machines (from 0xD80000 on are scratch space and the picture)
const unlike = (m, o) => { let n = m.pc === o.pc ? 0 : 1; for (let a = 0; a < 0xD80000; a++) if (m.M[a] !== o.M[a]) n++; for (let i = 0; i < 16; i++) if (m.R[i] !== o.R[i]) n++; return n; };

// the same life in both: words, a page, the mouse, keys, another size, a definition, a theorem of one's own
const life = [
  ['say', '6 * 7'], ['say', 'rev [1, 2, 3]'], ['say', '"∀ → é"'], ['say', '1 + "two"'], ['picture', 'opening.ppm'], ['say', 'go_to_thing "The law"'], ['wait', 110], ['picture', 'law.ppm'],
  ['click', 205, 505], ['wait', 25], ['picture', 'light.ppm'], ['size', 900, 700], ['say', 'go_to_thing "The language"'], ['wait', 110], ['picture', 'language.ppm'],
  ['say', 'add_definition "seen_in_c x = x * x + 1"'], ['say', 'map seen_in_c (range 1 5)'], ['say', 'code_is_right "seen_in_c"'], ['key', 27], ['wait', 20], ['say', 'open_finder ()'], ['type', 'List a -> (Int, b)'], ['wait', 3], ['picture', 'finder.ppm'], ['say', 'finder.find_line.body_text'], ['say', 'euclid 1071 462'], ['say', 'length !lintels'], ['picture', 'last.ppm']];
const lines = [`:clock ${CLOCK}`, ...life.map(([what, ...more]) => (what === 'say' ? more[0] : `:${what} ${more.join(' ')}`)), ':keep kept.html'];
const t1 = performance.now(), out = talk('henge.html', lines), took = performance.now() - t1, w = await open('henge.html');
for (const [what, a, b] of life) {
  if (what === 'say') w.say(a); else if (what === 'wait') for (let i = 0; i < a; i++) w.next();
  else if (what === 'picture') same_picture(w, a);
  else if (what === 'click') for (const k of [1, 2, 3]) w.next([[k, a, b, 0]]);
  else if (what === 'size') { w.wide = a; w.high = b; w.next([[7, 0, 0, 0]]); } else if (what === 'key') w.next([[5, a, 0, 0]]);
  else for (const c of a) w.next([[5, /[a-z0-9]/i.test(c) ? c.toUpperCase().charCodeAt(0) : 0, c.charCodeAt(0), 0]]);
}
const heard = out.replace(/^(> )+/gm, '').split('\n').filter((l) => l && !l.startsWith('kept as ')); assert.deepEqual(heard, w.said.flatMap((s) => s.split('\n')).filter((l) => l));
assert.deepEqual(heard.slice(0, 2), ['42 : Int', '[3, 2, 1] : List Int']); assert.ok(heard.includes('[2, 5, 10, 17, 26] : List Int')); assert.ok(heard.includes('"List a -> (Int, b)" : String'), heard.join('\n')); assert.ok(heard.some((l) => l.startsWith('Shown ')), 'code is proved right there as well');

// What was kept is the memory after all this: every word of it, and every register, is what the machine of
// the browser holds at this moment. (And one that is not is noticed.) Both go on from there.
const memory = await read('kept.html'); assert.equal(unlike(memory, w.m), 0, 'words that are not the same'); memory.M[0x200000] ^= 1; assert.equal(unlike(memory, w.m), 1);
const kept = await open('kept.html'); kept.say('seen_in_c 6'); assert.deepEqual(kept.said, ['37 : Int']); assert.match(talk('kept.html', ['seen_in_c 7', 'finder.find_line.body_text']), /50 : Int[^]*"List a -> \(Int, b\)" : String/);
const size = (f) => (readFileSync(path.join(at, f)).length / 1e6).toFixed(1);

// And with nothing but this program the file makes the file: a world that is raised there from the source in it is the
// one that stands in the file, every word and every register, after as many instructions.
const t2 = performance.now(), told_so = talk('henge.html', ['raise_anew ()', ':wait 14', '!raising_remark']); assert.match(told_so, /The new world stands, after [0-9,]+ million instructions\./, told_so.slice(-2000)); const raising = performance.now() - t2;
assert.equal(unlike(await read('henge-new.html'), await read('henge.html')), 0, 'the world raised in C is another one'); const told_count = (f) => +/"icount":(\d+)/.exec(readFileSync(path.join(at, f), 'utf8'))[1]; assert.equal(told_count('henge-new.html'), told_count('henge.html'));
console.log(`elsewhere: ${program.split('\n').length - 1} lines of C from the head of the file, without a warning, live the same life: ${heard.length} answers, ${life.filter(([x]) => x === 'picture').length} pictures and in the end every word of memory the same, in ${(took / 1000).toFixed(1)} s; what they keep (${size('kept.html')} MB) goes on in both; and from the source in the file they raise the world of the file, the same in every word, in ${(raising / 1000).toFixed(0)} s; ${((performance.now() - t0) / 1000).toFixed(0)} s in all`);
