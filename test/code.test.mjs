// Proofs about compiled code. What the compiler made of small functions is shown to do what their
// texts say; and, which matters as much, code that is wrong is refused: every instruction of some
// functions is spoilt in several ways, and whatever is still "shown" is run on many arguments, to
// see whether the spoilt code does not do the same after all.
import assert from 'node:assert/strict';
import { wake } from './look.mjs';
import { Machine, disasm } from '../host/machine.js';

const s = wake(), M = s.m.M, quoted = (t) => '"' + t.replace(/[\\"]/g, '\\$&').replace(/\n/g, '\\n') + '"';
const verdict = (n) => s.say(`match code_is_right "${n}" with | Shown l -> (if assumed l.lintel_thm == [] then "shown" else "ASSUMED") | Beyond w -> "beyond: " ^ w | Not_shown w -> "not shown: " ^ w`).replace(/ : String$/, '').slice(1, -1);
const entry = (n) => parseInt(s.say(`match get_global "${n}" with | Some g -> g.entry | None -> 0`)), add = (t) => { const r = s.say(`(define_new "test" ${quoted(t)}).gname`); assert.match(r, /^"/, r); return JSON.parse(r.replace(/ : String$/, '')); };

const mine = { larger: 'larger a b = if a > b then a else b', times: 'times b n acc = if n == 0 then acc else times b (n - 1) (acc * b)', odd_one: 'odd_one x = not (x .&. 1 == 0) && x < 100', near: 'near x y = (let d = x - y; if d < 0 then 0 - d else d) <= 3' };
for (const n in mine) add(mine[n]);
const right = ['euclid', 'min', 'clamp', 'sign', 'is_digit', 'is_lower', 'hex_value', 'hex_digit', 'rgb', 'mulq', 'turn_by', ...Object.keys(mine)];
for (const n of right) assert.equal(verdict(n), 'shown', n);
for (const [n, why] of [['map', /changes the memory/], ['idiv', /changes the memory|calls/], ['compute_op', /more than words/], ['not_there', /nothing called/]]) { const v = verdict(n); assert.match(v, /^beyond/); assert.match(v, why, `${n}: ${v}`); }

// the code of a function run by itself, on a machine that holds nothing else
const alone = new Machine({ jit: false });
const run = (from, words, args) => {
  alone.R.fill(0); words.forEach((w, i) => { alone.M[from + i] = w; }); alone.M[0x100] = 0xb0000000 | 0; args.forEach((v, i) => { alone.R[i + 1] = v; }); alone.R[15] = 0x100; alone.R[14] = 0x9000; alone.pc = from; alone.halted = false;
  alone.run(3000); return alone.halted && alone.pc === 0x101 && alone.R[15] === 0x100 && alone.R[14] === 0x9000 ? alone.R[1] : 'lost';
};
let seed = 11; const rand = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) | 0; return (seed >>> 8) % n; };
const telling = [0, 1, -1, 2, 3, 4, 47, 48, 57, 58, 64, 65, 70, 90, 96, 97, 99, 100, 101, 102, 122, 0x7fffffff, -0x80000000], value = () => (rand(3) ? telling[rand(telling.length)] : (rand(65536) << 16) | rand(65536));
// what each of them should give, told once more and by somebody else
const meant = { larger: (a, b) => (a > b ? a : b), clamp: (lo, hi, x) => (x < lo ? lo : x > hi ? hi : x), is_digit: (c) => (c >= 48 && c <= 57 ? 1 : 0), times: (b, n, acc) => { for (; n !== 0; n = (n - 1) | 0) acc = Math.imul(acc, b); return acc; }, near: (x, y) => { const d = (x - y) | 0; return (d < 0 ? (0 - d) | 0 : d) <= 3 ? 1 : 0; } };
let spoilt = 0, refused = 0, same = 0; const passed = [];
for (const [n, arity] of [['larger', 2], ['clamp', 3], ['is_digit', 1], ['times', 3], ['near', 2]]) {
  // (only its own instructions: what lies behind them is the beginning of something else)
  const from = entry(n), size = parseInt(s.say(`match get_global "${n}" with | Some g -> g.code_size | None -> 0`)) - 4, code = Array.from(M.subarray(from, from + size));
  assert.equal(code[size - 1] >>> 27 === 17 || code[size - 1] >>> 27 === 18, true, `${n} does not end with a jump`);
  for (let i = 0; i < size; i++) {
    const w = code[i], op = w >>> 27, changes = [];
    if (op < 15) changes.push(w ^ (1 << 27), w ^ (1 << 23), w ^ (1 << 19), w ^ 1, w ^ (1 << 14)); else if (op === 19 || op === 20) changes.push((w & 0x07ffffff) | ((39 - op) << 27), w + 1, w ^ (1 << 23)); else if (op === 17) changes.push(w ^ (1 << 19), w ^ 1); else if (op === 18) changes.push(w + 1);
    for (const bad of changes.filter((_, k) => (k + i) % 3 !== 0)) {
      s.say(`poke ${from + i} (${bad | 0})`); const v = verdict(n); s.say(`poke ${from + i} (${w})`); spoilt++;
      assert.doesNotMatch(v, /ASSUMED/);
      if (v !== 'shown') { refused++; continue; }
      const other = code.slice(); other[i] = bad | 0; same++; passed.push(`${n} ${i}: ${disasm(w)} -> ${disasm(bad)}`);
      for (let k = 0; k < 400; k++) { const args = Array.from({ length: arity }, value); if (n === 'times') args[1] = rand(40); assert.equal(run(from, code, args), meant[n](...args), `${n} ${args}`); assert.equal(run(from, other, args), meant[n](...args), `${n}: instruction ${i} was spoilt (${(bad >>> 0).toString(16)} for ${(w >>> 0).toString(16)}), and this was "shown"; arguments ${args}`); }
    }
  }
  assert.equal(verdict(n), 'shown', `${n}, mended`);
}
if (process.argv[2]) console.log(passed.join('\n'));
assert.ok(spoilt >= 100 && refused > 0.9 * spoilt, `${spoilt} spoilt, only ${refused} refused`);
console.log(`code: ${right.length} functions shown right; of ${spoilt} spoilt ones ${refused} were refused, and the other ${same} do the same as before`);
