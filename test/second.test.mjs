// The whole proof, followed by a second kernel.
//
// The theorems are made in Henge by the kernel of src/30-lintel.sn. Here each of its rules tells
// the world, every time it is used, on what, and what came of it. A second kernel, written apart
// (kernel.mjs), then does the same step by itself and compares: what is assumed, and what follows.
// So whatever is wrong in the first kernel, in its compiler, or in the machine that runs both,
// cannot make a theorem unless the second is wrong in the same way.
//
//   node --stack-size=50000 --max-old-space-size=6000 test/second.test.mjs
import assert from 'node:assert/strict';
import { chapters } from '../boot/run0.js';
import { readText } from '../host/door.js';
import { buildImage, boot, extraChapter } from './lib.mjs';
import { Kernel } from './kernel.mjs';

// ---------------------------------------------------------------- the second kernel by itself
//
// It must refuse what is not so, or to agree with it would mean nothing.
{
  const k = new Kernel(), a = k.tyVar('a'), x = k.variable('x', a), y = k.variable('y', a), p = k.variable('p', k.bool), q = k.variable('q', k.bool); let refused = 0;
  const refuse = (what, f) => { let r; try { r = f(); } catch { refused++; return; } assert.fail(`the second kernel allows ${what}: ${r && r.c !== undefined ? k.show(r.c) : r}`); };
  k.datatype('Num', [], () => [['0', []], ['Suc', [k.op('Num', [])]]]); const num = k.op('Num', []), zero = k.constant('0', num), suc = k.constant('Suc', k.fun(num, num)), n = k.variable('n', num), m = k.variable('m', num);
  refuse('abstraction over something assumed', () => k.abs(x, k.assume(k.eq(x, y))));
  refuse('a chain that does not meet', () => k.trans(k.refl(x), k.refl(y)));
  refuse('wrong types combined', () => k.combine(k.refl(suc), k.refl(p)));
  refuse('another statement', () => k.equalTruth(k.refl(p), k.truth()));
  refuse('an instance of another type', () => k.inst([[x, p]], k.refl(x)));
  refuse('a statement that is none', () => k.assume(n));
  refuse('a loose variable', () => k.refl(k.bound(0)));
  refuse('a constant at a wrong type', () => k.constant('T', num));
  refuse('a definition with a free variable', () => k.define('d', k.lam(a, x)));
  refuse('a definition with a hidden type', () => k.define('d', k.eq(k.lam(a, k.bound(0)), k.lam(a, k.bound(0)))));
  refuse('a second definition', () => k.define('T', k.constant('F', k.bool)));
  refuse('an empty type', () => k.datatype('Void', [], () => [['more', [k.op('Void', [])]]]));
  refuse('a type of its own functions', () => k.datatype('Curry', [], () => [['start', []], ['wrap', [k.fun(k.op('Curry', []), k.bool)]]]));
  refuse('one maker twice', () => k.datatype('Twin', [], () => [['twin', []], ['twin', []]]));
  const rec = (f, ty, e) => () => k.recursion(f, ty, () => e(k.constant(f, ty))), nb = k.fun(num, k.bool), sn = k.app(suc, n), T = k.constant('T', k.bool);
  refuse('recursion that goes nowhere', rec('r1', nb, (f) => [k.eq(k.app(f, zero), T), k.eq(k.app(f, sn), k.eq(k.app(f, sn), T))]));
  refuse('recursion upwards', rec('r2', nb, (f) => [k.eq(k.app(f, zero), T), k.eq(k.app(f, sn), k.app(f, k.app(suc, sn)))]));
  refuse('recursion with a case missing', rec('r3', nb, (f) => [k.eq(k.app(f, zero), T)]));
  refuse('recursion with a variable from nowhere', rec('r4', k.fun(num, num), (f) => [k.eq(k.app(f, zero), m), k.eq(k.app(f, sn), n)]));
  // (a property is put together by hand: what is not whole yet has no type that could be asked)
  const same = k.constant('=', k.fun(num, nb)), P = k.lam(num, k.app(k.app(same, k.bound(0)), zero)), isZero = (t) => k.eq(t, zero);
  refuse('induction without its step', () => k.induction(P, [[[], k.refl(zero)]], n));
  refuse('induction with something assumed', () => k.induction(P, [[[], k.refl(zero)], [[n], k.assume(isZero(sn))]], m));
  // and what is so, it must allow: p = q from q = p, and an induction
  const e = k.assume(k.eq(p, q)), c = k.constant('=', k.fun(k.bool, k.fun(k.bool, k.bool))), back = k.equalTruth(k.combine(k.combine(k.refl(c), e), k.refl(p)), k.refl(p)); assert.equal(back.c, k.eq(q, p)); assert.deepEqual(back.h, [k.eq(p, q)]);
  const Q = k.lam(num, k.app(k.app(same, k.bound(0)), k.bound(0))); assert.equal(k.induction(Q, [[[], k.refl(zero)], [[n], k.refl(sn)]], m).c, k.eq(m, m));
  assert.equal(refused, 20); console.log(`second: by itself it refuses ${refused} things that are not so`);
}

// ---------------------------------------------------------------- the first kernel made to tell

const kinds = ['truth', 'eta', 'refl', 'trans', 'mk_comb', 'abs_rule', 'beta', 'assume', 'eq_mp', 'deduct', 'inst', 'inst_type', 'define', 'datatype', 'induct', 'define_by'];
const telling = (text) => {
  const a = 'truth = Thm [] (Const "T" bool_ty) (Because "truth" [])'; assert.ok(text.includes(a)); text = text.replace(a, 'truth = told 0 0 0 0 (Thm [] (Const "T" bool_ty) (Because "truth" []))');
  // nobody else may make a theorem: every use of the constructor is in one of these
  let wrappers = '\n-- (for the second kernel)\ntold : Int -> Int -> Int -> Int -> a -> a\ntold kind a b c r =\n  poke 68 (addr r)\n  ask (100 + kind) a b c\n  r\n';
  kinds.slice(1).forEach((n, i) => {
    const sig = new RegExp(`^${n} : (.*)$`, 'm').exec(text); assert.ok(sig, n); const args = ['a1', 'a2', 'a3'].slice(0, sig[1].replace(/\([^()]*(\([^()]*\))*[^()]*\)/g, 'X').split('->').length - 1);
    const before = text.length; text = text.replace(new RegExp(`^${n} `, 'gm'), `${n}_inner `); assert.equal(text.length - before, 12, `${n} is defined in another way than was thought`);
    wrappers += `\n${n} : ${sig[1]}\n${n} ${args.join(' ')} = told ${i + 1} ${[0, 1, 2].map((k) => (args[k] ? `(addr ${args[k]})` : '0')).join(' ')} (${n}_inner ${args.join(' ')})\n`;
  });
  const owners = []; let name = ''; for (const l of text.split('\n')) { const m = /^([a-z_]+)\b/.exec(l); if (m) name = m[1]; if (/(^|[^A-Za-z_>-])Thm (\[\]|\[p\]|\(fold|\(join|h )/.test(l.replace(/\(Thm \w+ \w+ _( as \w+)?\)/g, '').replace(/\(Thm h s _\)/g, '').replace(/^type .*$/, ''))) owners.push(name); }
  for (const o of owners) assert.ok(o === 'truth' || kinds.includes(o.replace(/_inner$/, '')), `${o} makes theorems as well`);
  return text + wrappers;
};
const list = chapters().filter((c) => !/90-henge/.test(c.file)).map((c) => (/30-lintel/.test(c.file) ? { ...c, text: telling(c.text) } : c));
const { mem } = buildImage([...list, extraChapter('./large.sn')], 'large_main', true);
const m = boot(mem), M = m.M, k = new Kernel(), at = (p) => p & 0xffffff;

// ---------------------------------------------------------------- reading its terms
//
// A thing keeps its address as long as it is in use, and no place is used again before the next
// collection. So what was read at an address is remembered until then.
let epoch = 0, collections = M[25]; const when = new Int32Array(1 << 24), what = new Int32Array(1 << 24);
const remembered = (read) => (p) => { const a = at(p); if (when[a] === epoch) return what[a]; const r = read(a); when[a] = epoch; what[a] = r; return r; };
const textAt = new Map(), text = (p) => { const a = at(p); let s = textAt.get(a); if (s === undefined) { s = readText(m, p); textAt.set(a, s); } return s; };
const each = (p, f) => { const out = []; for (; p !== 0; p = M[at(p) + 2]) { assert.equal(M[at(p)] & 255, 1, 'this is no list'); out.push(f(M[at(p) + 1])); } return out; };
const type = remembered((a) => ((M[a] & 255) === 0 ? k.tyVar(text(M[a + 1])) : k.op(text(M[a + 1]), each(M[a + 2], type))));
const term = remembered((a) => {
  switch (M[a] & 255) {
    case 0: return k.variable(text(M[a + 1]), type(M[a + 2]));
    case 1: return k.bound(M[a + 1]);
    case 2: return k.constant(text(M[a + 1]), type(M[a + 2]));
    case 3: return k.app(term(M[a + 1]), term(M[a + 2]));
    case 4: return k.lam(type(M[a + 2]), term(M[a + 3]));
    default: throw new Error('this is no term');
  }
});
const pair = (f, g) => (p) => [f(M[at(p) + 1]), g(M[at(p) + 2])];

// what the second kernel has made, by the address at which the first keeps the same theorem
const made = new Map(), known = (p) => { const t = made.get(at(p)); if (!t) throw new Error('a theorem that nobody has proved'); return t; };
const agree = (p, th) => {
  const a = at(p), h = k.each_once(each(M[a + 1], term)), c = term(M[a + 2]);
  if (c !== th.c) throw new Error(`it follows something else:\n  first   ${k.show(c).slice(0, 600)}\n  second  ${k.show(th.c).slice(0, 600)}`);
  if (h.length !== th.h.length || h.some((t, i) => t !== th.h[i])) throw new Error(`something else is assumed:\n  first   ${h.map((t) => k.show(t)).join('; ').slice(0, 600)}\n  second  ${th.h.map((t) => k.show(t)).join('; ').slice(0, 600)}`);
};
const follow = [
  () => k.truth(), (f) => k.eta(term(f)), (t) => k.refl(term(t)), (p, q) => k.trans(known(p), known(q)), (p, q) => k.combine(known(p), known(q)), (v, p) => k.abs(term(v), known(p)), (t) => k.beta(term(t)), (t) => k.assume(term(t)),
  (p, q) => k.equalTruth(known(p), known(q)), (p, q) => k.deduct(known(p), known(q)), (s, p) => k.inst(each(s, pair(term, term)), known(p)), (s, p) => k.instType(each(s, pair(text, type)), known(p)),
  (c, t) => k.define(text(c), term(t)), (n, v, w) => k.datatype(text(n), each(v, text), () => each(w, pair(text, (l) => each(l, type)))),
  (p, c, x) => k.induction(term(p), each(c, pair((l) => each(l, term), known)), term(x)), (f, ty, e) => k.recursion(text(f), type(ty), () => each(e, term)),
];

// ---------------------------------------------------------------- side by side

const counts = new Array(16).fill(0), t0 = performance.now(); let wrong = 0, last = null, said = '', steps = 0;
for (epoch = 1; ;) {
  m.run(4e11); assert.ok(m.halted, 'this takes too long'); const q = M[64];
  if (q >= 100 && q < 116) {
    if (M[25] !== collections) { collections = M[25]; epoch++; textAt.clear(); }
    const kind = q - 100, r = M[68]; counts[kind]++; steps++;
    try {
      const th = follow[kind](M[65], M[66], M[67]);
      if (kind === 15) { const ps = each(r, (p) => p); assert.equal(ps.length, th.length); ps.forEach((p, i) => { agree(p, th[i]); made.set(at(p), th[i]); }); }
      else if (kind !== 13) {
        agree(r, th);
        // now and then the first kernel is made out to have said what it said before: that must be noticed
        if (steps % 5000 === 0 && last && last.c !== th.c) { assert.throws(() => agree(r, last)); wrong++; }
        made.set(at(r), th); last = th;
      }
    } catch (e) { console.log(`step ${steps}, ${kinds[kind]}: ${e.message}`); process.exit(1); }
    continue;
  }
  if (q === 13) { said = readText(m, M[65]); if (process.argv[2]) console.log(((performance.now() - t0) / 1000).toFixed(1) + 's', steps, said.slice(0, 300)); continue; }
  if (q === 3) { m.invalidate(M[65], M[66]); continue; } if (q === 14) { M[65] = 0; continue; }
  break;
}
assert.equal(readText(m, M[65]), 'done'); assert.ok(steps > 1e6, `only ${steps} steps were told`); assert.ok(wrong > 100);
// the last theorem, as the second kernel has it
assert.deepEqual(last.h.length, 0, 'the last step still assumes something');
console.log(`second: a kernel written apart has followed ${steps.toLocaleString('en')} steps (${kinds.map((n, i) => `${n} ${counts[i]}`).join(', ')}) and agrees with every one; ${k.n.toLocaleString('en')} terms, ${k.constants.size} constants; ${((performance.now() - t0) / 1000).toFixed(0)} s`);
console.log(`second: ${steps.toLocaleString('en')} steps followed by a kernel written apart, all the same: ${said.slice(0, 60)}`);
