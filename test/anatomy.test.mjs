// Anatomy: the tree of calls read off a recording must account for every instruction, and
// must agree with what Why finds in quite another way, by walking the stack.
import assert from 'node:assert/strict';
import { wake } from './look.mjs';

const s = wake(), { past } = s; s.step([[7, 0, 0, 0]]);
const go = (n) => { for (let i = 0; i < n; i++) s.step(); };
const list = (r) => { assert.ok(!r.startsWith('!'), r); return JSON.parse(r.replace(/ : [^"]*$/, '')); };
const click = (x, y) => { s.step([[1, x, y, 0]]); s.step([[2, x, y, 0]]); s.step([[3, x, y, 0]]); s.step(); };

let compared = 0, steps = 0;
for (const where of ['go_to_stop 0', 'go_to_thing \"Ask why\"', 'fly_to_stone "low_app"']) {
  s.say(where); go(90); s.say('inquire 0 0 0'); go(1); s.say('recorded_length ()');
  const { t, k } = past.calls(), n = past.n, own = new Map(); steps += n;
  let sum = 0; const path = [];
  for (let i = 0; i < k; i++) {
    const [b, e, d, f, o] = t.subarray(5 * i, 5 * i + 5); sum += o; path.length = d;
    assert.ok(e > b && o >= 0 && (d === 0 || (b >= path[d - 1][0] && e <= path[d - 1][1])), `call ${i} lies within its caller`);
    path.push([b, e]); own.set(f, (own.get(f) || 0) + o);
  }
  assert.equal(sum, n, 'every instruction belongs to one call');
  // the callers of some instructions, found in two ways
  for (let j = 1; j < 14; j++) {
    const at = Math.floor(n * ((j * 0.6180339) % 1)), by_tree = past.callsWithin(at, at + 1, 1, 1e9);
    const tree = []; for (let i = 0; i < by_tree.length; i += 4) tree[by_tree[i + 2]] = by_tree[i + 3];
    const stack = list(s.say(`map (\\(c : Call) -> match global_at c.call_pc with | Some g -> g.gname | None -> "-") (calls_at ${at})`)).reverse();
    const names = list(s.say(`map (\\a -> match global_at a with | Some g -> g.gname | None -> "-") [${tree.join(', ')}]`));
    assert.deepEqual(names.slice(-stack.length), stack, `who was under way at step ${at}`); compared++;
  }
}

// and back through every door one came by: asked, its moment, another instruction, its moment
s.say('leave_inquiry ()'); s.say('go_to_thing \"Ask why\"'); go(90);
s.step([[2, 200, 135, 2], [3, 200, 135, 2]]); go(4);
const scene = () => s.say('match inquiry.scenes with | (c : Scene) :: _ -> c.seen_at | [] -> 0 - 1');
const asked = scene(), moment = s.say('recorded_moment ()'); assert.notEqual(asked, '-1 : Int');
const cut = () => s.say('match !the_cut with | Some (a : Anatomy) -> a.marked_step | None -> 0 - 2');
s.say('match inquiry.scenes with | (c : Scene) :: _ -> dissect c.seen_at (way_back_here ()) | [] -> ()'); go(60);
assert.equal(cut(), asked); const first = cut();
s.say('match !the_cut with | Some a -> ask_step a 1000 | None -> ()'); go(2); assert.equal(scene(), '1000 : Int');
s.say('dissect 1000 (way_back_here ())'); go(2); assert.equal(cut(), '1000 : Int');
const escape = () => { s.step([[5, 27, 0, 0]]); go(2); };
escape(); assert.equal(scene(), '1000 : Int'); escape(); assert.equal(cut(), first); escape(); assert.equal(scene(), asked); assert.equal(s.say('recorded_moment ()'), moment);
escape(); assert.equal(s.say('is_none !curtain'), 'True : Bool'); assert.equal(s.say('!trouble'), '"" : String');
console.log(`anatomy: ${(steps / 1e6).toFixed(0)} million instructions accounted for; ${compared} of them with the same callers by the stack`);
