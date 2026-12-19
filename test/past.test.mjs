// The past: any moment lived again must be the same in every word, and recordings must tell
// the truth about what stored what.
import assert from 'node:assert/strict';
import { wake } from './look.mjs';
import { Past } from '../host/past.js';

const HELD = 0xD80000;                                    // scratch space and the picture are not history
const hash = (M, n = HELD) => { let h = 0; for (let i = 0; i < n; i++) h = (Math.imul(h, 31) + M[i]) | 0; return h; };

const s = wake(900, 600), { m, past } = s;
past.markEvery = 4e7;
const seen = new Map();
const note = () => seen.set(past.count - 1, [hash(m.M), m.icount, m.pc, hash(m.M.subarray(0xE00000), 900 * 600)]);
// a short life: light at work, flights, questions, a definition replaced, keys typed
const life = [
  () => { for (let i = 0; i < 25; i++) s.step([[1, 100 + 20 * i, 300, 0]]); },
  () => s.say('fly_view 0 0 200000'),
  () => { for (let i = 0; i < 20; i++) s.step(); },
  () => s.say('map (\\x -> x * x) (range 1 10)'),
  () => s.say('match get_global "ease" with | Some g -> redefine g "ease t = t" | None -> 0'),
  () => s.say('fly_view 40000 200000 60000'),
  () => { for (let i = 0; i < 20; i++) s.step([[5, 0, 97 + (i % 26), 0]]); },
];
for (const f of life) { f(); note(); }
assert.ok(past.marks.length > 3, 'marks were made');

// live moments again in a scattered order
for (const k of [...seen.keys()].sort((a, b) => (a * 7) % 11 - (b * 7) % 11)) {
  past.seek(k);
  const [h, i, pc] = seen.get(k);
  assert.equal(past.p.icount, i, `moment ${k}: instruction count`); assert.equal(past.p.pc, pc);
  assert.equal(hash(past.p.M), h, `moment ${k}: memory`);
}
// pictures, also of moments at which a mark was made
for (const k of [...seen.keys(), ...past.marks.map((x) => x.k).filter((k) => k > 0)]) {
  const now = m.M.slice(0xE00000, 0xE00000 + 900 * 600);
  past.showPicture(k);
  const got = hash(m.M.subarray(0xE00000), 900 * 600);
  if (seen.has(k)) assert.equal(got, seen.get(k)[3], `picture of moment ${k}`);
  else { const p = new Past(m, new Uint8Array(new Int32Array([0]).buffer)); Object.assign(p, { ...past, marks: [past.marks[0]], p: null, painted: -1, j: -1 }); p.showPicture(k); assert.equal(hash(m.M.subarray(0xE00000), 900 * 600), got, `picture of marked moment ${k}`); }
  m.M.set(now, 0xE00000);
}

// a frame recorded one instruction at a time ends as the translated machine ended it
past.answer(0); s.step([[1, 450, 300, 0]]); const k0 = past.count - 1; s.step();
assert.deepEqual(past.answer(1).slice(1, 3), [k0, past.count]);
assert.equal(past.p.icount, m.icount); assert.equal(hash(past.p.M, 1 << 24), hash(m.M, 1 << 24), 'recorded frame');
// the stores of the recording explain the picture, and the words before it
const at = 0xE00000 + 300 * 900 + 450, [i, v] = past.answer(4, at, past.n);
assert.ok(i >= 0); assert.equal(v, m.M[at]);
assert.equal(past.wordAt(at, i + 1), v); assert.equal(past.wordAt(at, i), past.answer(4, at, past.n)[2]);
const [pc, value, word, addr] = past.answer(2, i);
assert.equal(word >>> 27, 16); assert.equal(addr, at); assert.equal(value, v);
const from = past.answer(3, (word >>> 23) & 15, i); assert.equal(from[1], v, 'the register that was stored held the value');

// of a frame that is too long to be recorded as a whole, the end is: the same as the end of the whole. (Whether its
// length is known beforehand or not.)
{
  const whole = past.n, pcs = past.pcs.slice(0, whole), vals = past.vals.slice(0, whole), stores = past.s, addr = past.sAddr.slice(0, stores), put = past.sNew.slice(0, stores), usual = past.longest;
  const is_end = (what) => {
    const n = past.n, off = whole - n, so = stores - past.s; assert.ok(n > 0 && n <= past.longest && past.frame === k0, what); assert.equal(past.p.icount, m.icount); assert.equal(hash(past.p.M, 1 << 24), hash(m.M, 1 << 24), what);
    let other = 0; for (let i = 0; i < n; i++) if (past.pcs[i] !== pcs[off + i] || past.vals[i] !== vals[off + i] - (m.M[pcs[off + i]] >>> 27 === 16 ? so : 0)) other++; for (let i = 0; i < past.s; i++) if (past.sAddr[i] !== addr[so + i] || past.sNew[i] !== put[so + i] || past.sAt[i] + off < 0) other++; assert.equal(other, 0, what); return n;
  };
  past.longest = 1 << 22; assert.ok(whole > 2 * past.longest, 'the frame is long enough for this'); past.pcs = new Int32Array(1 << 22); past.vals = new Int32Array(1 << 22);
  past.recordFrame(k0); assert.equal(is_end('its last part'), past.longest);
  past.seek(k0); const count = past.count; past.count = k0 + 1; past.begin(k0); past.live(true); past.count = count; assert.equal(is_end('begun anew'), whole % past.longest);
  past.longest = usual; past.recordFrame(k0); assert.equal(past.n, whole);
}

// a word that changed and changed back between two marks is still found
past.markEvery = 1e15;
const cell = +s.say('addr (ref 5)').split(' ')[0] & 0xffffff; s.say(`keep_cell := cast ${cell}`.replace(/.*/, `trail := (${cell}, 0, 0) :: !trail`));
s.say(`poke ${cell + 1} 6`); const there = past.count - 1; s.say(`poke ${cell + 1} 5`); const back = past.count - 1; s.step();
past.answer(0); s.step(); s.step(); past.answer(1);
assert.deepEqual(past.answer(6, cell + 1), [1, back - 1], 'the last change');
assert.deepEqual(past.answer(6, cell + 1), [1, there - 1], 'the change before it');

// going back for good
const k = [...seen.keys()][2];
past.returnTo(k); past.moment(); assert.equal(hash(m.M), seen.get(k)[0], 'returned'); s.step(); assert.equal(past.count, k + 2);
past.seek(k + 1); assert.equal(hash(past.p.M), hash(m.M), 'a new history from there');

// The second machine must never go on from a state that never was, nor with the faster form of other code than there
// was then. (All of these are tried, and then it is told which went wrong.)
const wrong = [], part = (name, f) => { try { f(); } catch (e) { wrong.push(`${name}: ${e.message.split('\n')[0]}`); } };
const life_of = () => { const s = wake(320, 240), say = (e) => { const r = s.say(e); assert.ok(r !== null && !r.startsWith('!'), `${e}: ${r}`); return r.replace(/ : [^:]*$/, ''); }; s.past.markEvery = 1e15; s.step([[7, 0, 0, 0]]); return { s, m: s.m, past: s.past, say }; };
const is_present = ({ m, past }, what) => { past.seek(past.count - 1); assert.equal(hash(past.p.M), hash(m.M), what); };
part('somebody asks from within the frame that is to be recorded', () => {
  const w = life_of(), { s, past, say } = w; s.step(); say('ask_why 100 100'); for (let i = 0; i < 3; i++) s.step(); assert.equal(say('length inquiry.scenes'), '1'); const [n, frame, count] = past.answer(1); assert.ok(n > 0 && frame + 1 < count); assert.equal(n, past.at[frame + 1] - past.at[frame], 'a whole frame is recorded');
  is_present(w, 'and from there on it goes right'); s.step(); is_present(w, 'and on');
  // and if one goes back to where the answer was awaited, it can still be given
  past.returnTo(frame + 1); past.moment(); assert.equal(s.m.M[64], 1); for (let i = 0; i < 3; i++) s.step(); assert.equal(say('match inquiry.scenes with | [(q : Scene)] -> q.seen_at > 0 | _ -> False'), 'True'); assert.ok(past.answer(1)[0] > 0); is_present(w, 'after going back');
});
part('other code stands now where some stood in a future that was given up', () => {
  const w = life_of(), { s, past, say } = w, loop = (k) => `add_definition "this_way n = if n == 0 then ${k} else this_way (n - 1)"`; past.markNext = true; s.step(); const k = past.count - 1;
  say(loop(5)); assert.equal(say('this_way 300000'), '5'); is_present(w, 'the one way'); past.returnTo(k); past.moment(); say(loop(7)); assert.equal(say('this_way 300000'), '7'); is_present(w, 'the other way');
});
part('other code stands in another story where some stood in ours', () => {
  const w = life_of(), { s, past, say } = w, loop = (name, k) => `let f n = if n == 0 then ${k} else f (n - 1)\n${name} := f 300000`; past.markNext = true; s.step(); const k = past.count - 1; s.step(); say(loop('last_x', 5));
  past.suppose(k, -1, past.count - 1, loop('last_y', 7)); while (!past.supposed.fate) past.supposeFrame(); assert.equal(past.supposed.fate, 1); past.becomeSupposed(); past.moment(); assert.equal(say('(!last_x, !last_y)'), '(5, 7)'); is_present(w, 'and lived once more');
});

// A definition that is carried out often is changed again and again; now and then one goes back and changes it in
// other ways, or lets another story be so in which it was changed. Then moments of all these versions are lived again
// in a scattered order.
let versions = 0, scattered = 0;
part('many versions of some code', () => {
  const { s, m, past, say } = life_of(), text = () => { versions++; return `work_on n = if n < 0 then work_on (n + 1) else ${Array.from({ length: versions % 7 + 1 }, (_, i) => `(n .^. ${100 * versions + i}) + `).join('')}0`; };
  say(`add_definition "${text()}"`); say('add_definition "work_all n sum = if n == 0 then sum else work_all (n - 1) (sum + work_on n)"');
  const work = () => say('work_all 200000 0'), change = () => { say(`match get_global "work_on" with | Some g -> redefine g "${text()}" | None -> fail "none"`); if (versions % 2) past.markNext = true; work(); work(); };
  for (let i = 0; i < 5; i++) change();
  for (const by of [6, 5, 9, 7]) { past.returnTo(past.count - by); past.moment(); work(); for (let i = 0; i < 4; i++) change(); }
  const k = past.count - 7; past.suppose(k, -1, past.count - 1, `let_be "${text()}"`); while (!past.supposed.fate) past.supposeFrame(); assert.equal(past.supposed.fate, 1); past.becomeSupposed(); past.moment(); work(); for (let i = 0; i < 3; i++) change();
  // (each of these finds out for itself whether it comes to the same number of instructions)
  for (let i = 0, j = 1; i < 60; i++, scattered++) { j = (j * 7919 + 31) % past.count; past.seek(j); }
  const last = past.count - 1, here = hash(m.M); past.restore(past.marks[0]); past.seek(last); assert.equal(hash(past.p.M), here, 'all of it once more'); assert.equal(past.p.icount, m.icount);
});
assert.deepEqual(wrong, []);
console.log(`past: ${seen.size} moments relived exactly, ${past.marks.length} marks, longest recording ${past.pcs.length >> 20}M; ${scattered} more, scattered over ${versions} versions of some code`);
