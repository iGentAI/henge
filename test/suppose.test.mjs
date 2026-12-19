// What if: history lived again with one thing otherwise must be exactly the history there
// would have been, whether it is only looked at or takes the place of ours.
import assert from 'node:assert/strict';
import { wake } from './look.mjs';

const HELD = 0xD80000, PICTURE = 0xE00000;
const hash = (M, a = 0, b = HELD) => { let h = 0; for (let i = a; i < b; i++) h = (Math.imul(h, 31) + M[i]) | 0; return h; };
const picture = (s) => hash(s.m.M, PICTURE, PICTURE + s.w * s.h);
const go = (s, n) => { for (let i = 0; i < n; i++) s.step(); };

// One life, with or without some of its deeds. Two worlds that are told the same at the same
// moments are the same, so a life without a deed is what a supposition has to find.
const KEY = [5, 49, 49, 0];
// where the question on the page is: its box has a colour of its own
const question = (s) => { for (let y = 100; y < 700; y++) { const v = s.m.M[PICTURE + y * s.w + 300]; if ((v & 0xffffff) === (18 | 22 << 8 | 28 << 16)) return y + 24; } assert.fail('there is no question on this page'); };
const life = (s, { key = true, said = null } = {}) => {
  s.step([[7, 0, 0, 0]]); s.say('go_to_thing \"Ask why\"'); go(s, 130);         // (until the flight is over)
  const y = question(s); s.step([[1, 300, y, 0]]); s.step([[2, 300, y, 0]]); s.step([[3, 300, y, 0]]);
  s.step([[5, 35, 0, 0]]);
  const at = s.past.count - 1;
  if (said) { s.replied = null; s.step([...(key ? [KEY] : []), { say: said }]); } else s.step(key ? [KEY] : []);
  go(s, 8); s.step([[5, 13, 0, 2]]); go(s, 12);
  return at;
};
const typed = (s) => s.say('match !focus with | Some (e : Editor) -> e.body_text | None -> ""');

const s = wake(), { past } = s, at = life(s), last = past.count - 1, truth = picture(s);
const live = (until = 1e9) => { while (!past.supposed.fate && past.supposed.j < until) past.supposeFrame(); };

// 1. the key was never struck
const other = wake(); life(other, { key: false });
assert.equal(other.past.count, past.count); assert.notEqual(picture(other), truth);
assert.deepEqual(past.deedBefore(last, 99), [last - 13, 0, 5, 13, 0, 2], 'the last thing done');
assert.deepEqual(past.deedBefore(last - 13, 0).slice(0, 3), [at, 0, 5], 'and the one before');
past.suppose(at, 0, last, null); live();
assert.equal(past.supposed.fate, 1); assert.equal(past.p.icount, other.m.icount);
assert.equal(hash(past.p.M), hash(other.m.M), 'every word of memory is as it would have been');
assert.equal(hash(past.p.M, PICTURE, PICTURE + s.w * s.h), picture(other), 'and every point of the picture');
const [, , differ] = past.showSupposed(-1); assert.ok(differ > 50 && differ < 5000, `${differ} points differ`); assert.equal(picture(s), picture(other));
past.showSupposed(-2); assert.equal(picture(s), truth, 'the picture as it is');

// 2. something was said that was not: the ground has another colour from then on
const SAID = 'let_be "turf = rgb 70 34 40"', third = wake(); life(third, { said: SAID });
past.suppose(at, -1, last, SAID); live();
assert.equal(past.p.icount, third.m.icount); assert.equal(hash(past.p.M), hash(third.m.M), 'as if it had been said');

// 3. what never ends is noticed
past.suppose(at, -1, last, 'let_be "ease t = ease (t + 1)"'); live(); assert.equal(past.supposed.fate, 1, 'nobody flies, so nobody asks');
past.suppose(at - 120, -1, last, 'let_be "ease t = ease (t + 1)"'); live(); assert.equal(past.supposed.fate, 2, 'a flight that never ends');

// 4. suppositions leave no trace in our own history
past.seek(last); assert.equal(hash(past.p.M, PICTURE, PICTURE + s.w * s.h), truth); const before = s.m.icount; s.step(); assert.ok(s.m.icount > before);
assert.equal(typed(s), '"6 * 71" : String');

// 5. let it be so: the other history becomes ours, with all its moments
past.suppose(at, 0, last, null); live(); const want = past.supposed.at.slice();
s.m.M[64] = 0; past.becomeSupposed(); past.moment();
assert.equal(past.count - 1, last); assert.equal(picture(s), picture(other)); assert.deepEqual([...past.at.slice(at + 1, last + 1)], want);
for (const k of [at - 1, at, at + 1, at + 9, last]) { past.seek(k); other.past.seek(k); assert.equal(hash(past.p.M), hash(other.past.p.M), `moment ${k} of the new history`); }
s.time = other.time; go(s, 3); go(other, 3); assert.equal(hash(s.m.M), hash(other.m.M), 'and both go on alike');
assert.equal(typed(s), '"6 * 7" : String'); assert.equal(s.say('1 + 1'), '2 : Int');

// 6. the same through the buttons
const press = (x, y) => { s.step([[1, x, y, 0]]); s.step([[2, x, y, 0]]); s.step([[3, x, y, 0]]); s.step(); };
s.step([KEY]); const key = past.count - 2; go(s, 5); press(s.w - 90, 24); go(s, 2);
assert.equal(s.say('map (\\(h : Happening) -> h.when_done) (take 1 rewind.things_done)'), `[${key}] : List Int`);
const panel = +s.say('rewind.panel_high >> 8').split(' ')[0], newest = +s.say('rewind.newest').split(' ')[0];
press(Math.round(24 + (s.w - 48) * (key - 1) / (newest - 1)), s.h - panel + 18); go(s, 12);
press(90, s.h - panel + 60 + 32 + 10);
for (let i = 0; i < 300 && s.say('supposition.fate < 1').startsWith('True'); i++) s.step();
assert.equal(s.say('(supposition.fate, supposition.points_apart > 0, supposition.in_words)'), '(1, True, "Suppose you had not struck the key ‘1’.") : (Int, Bool, String)');
press(310, s.h - 92 + 70); go(s, 2);
assert.equal(s.say('is_none !curtain'), 'True : Bool'); assert.equal(typed(s), '"6 * 7" : String');
assert.equal(s.say('!trouble'), '"" : String');
console.log(`suppose: a key unstruck, a colour otherwise, a flight without end; ${last - at} frames each, the same in every word`);
