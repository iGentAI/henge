// Finding: by name, by words, by type; and who uses what.
import assert from 'node:assert/strict';
import { wake } from './look.mjs';
import { chapters } from '../boot/run0.js';

const s = wake(); s.step([[7, 0, 0, 0]]);
const go = (n) => { for (let i = 0; i < n; i++) s.step(); };
const type = (t) => { for (const c of t) s.step([[5, 0, c.charCodeAt(0), 0]]); };
const list = (r) => { assert.ok(!r.startsWith('!'), r); return JSON.parse(r.replace(/ : [^"]*$/, '')); };
const found = () => list(s.say('map (\\(r : Found) -> str_concat [r.f_link, " ", r.f_name]) finder.found_all'));
let most = 0;
const seek = (q) => { if (s.say('finder.finding').startsWith('F')) type('/'); s.step([[5, 65, 97, 2]]); for (const c of q) { const t = s.m.icount; type(c); most = Math.max(most, s.m.icount - t); } return found(); };
go(3);

// names: exact ones first, then those that begin so, then the others
let r = seek('rev'); assert.match(r[0], /^def:rev rev : List a -> List a$/); assert.ok(r.includes('theorem:rev_rev rev_rev')); assert.equal(new Set(r).size, r.length);
assert.match(seek('Circle')[0], /^type:Circle/); assert.match(seek('henge')[0], /^thing:(source:)?henge/); assert.match(seek('Flip')[0], /^type:Act/);
// words, whatever letters they begin with
r = seek('heel stone'); assert.ok(r.some((x) => x.startsWith('def:build_henge')) && r.some((x) => x.startsWith('thing:The sky')), r.join());
assert.deepEqual(seek('no such words at all'), []);
// types: what fits the question, the closest first
r = seek('List a -> Int'); assert.match(r[0], /^def:length /); assert.ok(r.some((x) => x.startsWith('def:sum ')) && !r.some((x) => /^def:rev /.test(x)), r.join());
r = seek('(a -> b) -> List a -> List b'); assert.match(r[0], /^def:map /);
r = seek('Int -> Int -> Int -> Int'); assert.ok(r.some((x) => x.startsWith('def:clamp ')) && r.some((x) => x.startsWith('def:rgb ')), r.join());
assert.deepEqual(seek('Nonsense -> Int'), []); assert.deepEqual(seek('-> ->'), []);

// the keys choose, Enter goes there, and the plain is as it was
seek('paint_stone'); const before = s.say('(view.vx, view.vy)'); s.step([[5, 40, 0, 0]]); s.step([[5, 38, 0, 0]]); s.step([[5, 13, 0, 0]]); go(150);
assert.notEqual(s.say('(view.vx, view.vy)'), before); assert.equal(s.say('finder.finding'), 'False : Bool');
assert.equal(s.say('match tbl_get stones "paint_stone" with | Some (o : Stone) -> visible o.bx o.by (o.bx + o.bw) (o.by + o.bh) && size_of (u 15) > 900 | None -> False'), 'True : Bool');
type('/'); s.step([[5, 27, 0, 0]]); assert.equal(s.say('(finder.finding, is_none !focus)'), '(False, True) : (Bool, Bool)');

// who uses it: compared with a count of the words in the chapters (strings, characters and remarks are no words; each of
// them can contain what looks like another, so they are looked for all at once)
const text = chapters().filter((c) => c.file.endsWith('.sn')).map((c) => c.text.replace(/"(\\.|[^"\\])*"|(?<![A-Za-z0-9_'])'(\\.|[^'\\])'|--.*$/gm, (x) => (x[0] === '"' ? '""' : ''))).join('\n\n');
for (const name of ['frame_shape', 'write_centred', 'ring_note', 'gen']) {
  const users = list(s.say(`map (\\(g : Global) -> g.gname) (users_of "${name}")`)), want = new Set();
  for (const d of text.split(/\n(?=[a-z])/)) { const n = d.match(/^([a-z_][A-Za-z0-9_']*)/); if (n && !/^\S+ :/.test(d.split('\n')[0]) && new RegExp(`(?<![A-Za-z0-9_'.])${name}(?![A-Za-z0-9_'])`).test(d.replace(/^\S+/, ''))) want.add(n[1]); }
  assert.deepEqual(users.sort(), [...want].sort(), `who uses ${name}`);
}
s.say('match tbl_get stones "gen" with | Some o -> show_web o | None -> ()'); go(2);
assert.equal(s.say('!trouble'), '"" : String'); assert.ok(most < 9e7, `${(most / 1e6).toFixed(0)}M instructions for a key`);
console.log(`finding: by name, words and type; at most ${(most / 1e6).toFixed(0)}M instructions for a key that is struck, painting included`);
