// A second kernel for the logic of Henge.
//
// The first one is src/30-lintel.sn. This one was written from what the rules mean, not from that
// text, and works differently: every type and every term exists only once here, as a number, so
// that to be equal is to be the same number; what a term is, is found out when it is made. It
// knows nothing of Henge, of machines or of memories. It is not part of the artefact: it is there
// so that the theorems need not be believed on the word of one program (see second.test.mjs).
//
// The logic is Church's: functions with types, equality, and two truth values. A theorem is
// { h, c }: what is assumed (numbers of terms, in order, each once) and what follows.
'use strict';

const no = (why) => { throw new Error(why); };
const VAR = 0, BOUND = 1, CONST = 2, APP = 3, LAM = 4;

export class Kernel {
  constructor() {
    this.names = new Map(); this.nameOf = [];
    // types: { op, args } or { v }, with the names of their variables
    this.types = []; this.typeIds = new Map();
    this.arity = new Map([['Bool', 0], ['→', 2]]);
    // terms: kind, two parts, type (or -1 while some λ around it is missing), how many λs are
    // missing, and which of 32 kinds of free variables and of type variables it may have
    this.n = 0; this.room(1 << 20);
    this.table = new Int32Array(1 << 22).fill(-1);
    this.bool = this.op('Bool', []);
    const a = this.tyVar('a');
    this.constants = new Map([['=', this.fun(a, this.fun(a, this.bool))], ['T', this.bool], ['F', this.bool]]);
    this.shapes = new Map([['Bool', { vars: [], makers: [['T', []], ['F', []]] }]]);
    this.steps = 0;
  }

  room(n) {
    const old = this; const grow = (T, f) => { const t = new T(n); if (old[f]) t.set(old[f]); this[f] = t; };
    grow(Uint8Array, 'kind'); for (const f of ['a', 'b', 'ty', 'loose', 'vars', 'tvars']) grow(Int32Array, f);
  }
  name(s) { let i = this.names.get(s); if (i === undefined) { i = this.nameOf.length; this.nameOf.push(s); this.names.set(s, i); } return i; }

  // ---------------------------------------------------------------- types

  type(key, make) { let i = this.typeIds.get(key); if (i === undefined) { const t = make(); i = this.types.length; this.types.push(t); this.typeIds.set(key, i); } return i; }
  tyVar(v) { return this.type('?' + v, () => ({ v, names: [v], mask: 1 << (this.name(v) & 31) })); }
  op(op, args) {
    return this.type(op + '(' + args.join() + ')', () => {
      if (this.arity.get(op) !== args.length) no(`there is no type ${op} with ${args.length} parameters`);
      const names = [...new Set(args.flatMap((t) => this.types[t].names))]; return { op, args, names, mask: args.reduce((m, t) => m | this.types[t].mask, 0) };
    });
  }
  fun(a, b) { return this.op('→', [a, b]); }
  // what a function type takes and gives
  parts(t) { const f = this.types[t]; if (!f || f.op !== '→') no('this is not a function'); return f.args; }
  substType(t, s) { const u = this.types[t]; if (u.v !== undefined) return s.has(u.v) ? s.get(u.v) : t; if (!u.names.some((v) => s.has(v))) return t; return this.op(u.op, u.args.map((x) => this.substType(x, s))); }
  // can p become t by putting types for its variables?
  matches(p, t, s = new Map()) {
    const u = this.types[p]; if (u.v !== undefined) { if (s.has(u.v)) return s.get(u.v) === t; s.set(u.v, t); return true; }
    const w = this.types[t]; return w.op === u.op && w.args.length === u.args.length && u.args.every((x, i) => this.matches(x, w.args[i], s));
  }

  // ---------------------------------------------------------------- terms

  term(kind, a, b) {
    let h = (Math.imul(a, 0x9E3779B1) ^ Math.imul(b + kind, 0x85EBCA77)); h ^= h >>> 15; const mask = this.table.length - 1; let at = h & mask;
    for (let i; (i = this.table[at]) >= 0; at = (at + 1) & mask) if (this.kind[i] === kind && this.a[i] === a && this.b[i] === b) return i;
    if (this.n === this.kind.length) this.room(this.n * 2);
    const i = this.n; this.kind[i] = kind; this.a[i] = a; this.b[i] = b; this.describe(i, kind, a, b);
    this.n++; this.table[at] = i;
    if (this.n * 2 > this.table.length) { const old = this.table; this.table = new Int32Array(old.length * 2).fill(-1); const m = this.table.length - 1; for (let j = 0; j < this.n; j++) { let g = (Math.imul(this.a[j], 0x9E3779B1) ^ Math.imul(this.b[j] + this.kind[j], 0x85EBCA77)); g ^= g >>> 15; let p = g & m; while (this.table[p] >= 0) p = (p + 1) & m; this.table[p] = j; } }
    return i;
  }
  // what is known of a new term; here it is refused if it makes no sense
  describe(i, kind, a, b) {
    let loose = 0, vars = 0, tvars = 0, ty = -1;
    if (kind === VAR) { ty = b; vars = 1 << ((Math.imul(a, 31) + b) & 31); tvars = this.types[b].mask; }
    else if (kind === CONST) { const g = this.constants.get(this.nameOf[a]); if (g === undefined || !this.matches(g, b)) no(`there is no constant ${this.nameOf[a]} of this type`); ty = b; tvars = this.types[b].mask; }
    else if (kind === BOUND) loose = a + 1;
    else if (kind === APP) { loose = Math.max(this.loose[a], this.loose[b]); vars = this.vars[a] | this.vars[b]; tvars = this.tvars[a] | this.tvars[b]; if (!loose) ty = this.apply(this.ty[a], this.ty[b]); }
    else { loose = Math.max(0, this.loose[b] - 1); vars = this.vars[b]; tvars = this.tvars[b] | this.types[a].mask; if (!loose) ty = this.fun(a, this.typeWithin(b, [a])); }
    this.loose[i] = loose; this.vars[i] = vars; this.tvars[i] = tvars; this.ty[i] = ty;
  }
  apply(f, x) { const [a, b] = this.parts(f); if (a !== x) no('a function applied to the wrong type of thing'); return b; }
  // the type of a term within λs of these types, the innermost last
  typeWithin(t, around) {
    if (!this.loose[t]) return this.ty[t];
    switch (this.kind[t]) {
      case BOUND: { const i = around.length - 1 - this.a[t]; if (i < 0) no('a variable that belongs to nothing'); return around[i]; }
      case APP: return this.apply(this.typeWithin(this.a[t], around), this.typeWithin(this.b[t], around));
      default: { around.push(this.a[t]); const r = this.typeWithin(this.b[t], around); around.pop(); return this.fun(this.a[t], r); }
    }
  }
  variable(name, ty) { return this.term(VAR, this.name(name), ty); }
  bound(i) { return this.term(BOUND, i, 0); }
  constant(name, ty) { return this.term(CONST, this.name(name), ty); }
  app(f, x) { return this.term(APP, f, x); }
  lam(ty, body) { return this.term(LAM, ty, body); }

  whole(t) { if (this.loose[t]) no('a term with a variable that belongs to nothing'); return t; }
  statement(t) { if (this.ty[this.whole(t)] !== this.bool) no('this is not a statement'); return t; }
  eq(a, b) { const t = this.ty[this.whole(a)]; return this.app(this.app(this.constant('=', this.fun(t, this.fun(t, this.bool))), a), b); }
  sides(c) { const f = this.a[c]; if (this.kind[c] !== APP || this.kind[f] !== APP || this.kind[this.a[f]] !== CONST || this.nameOf[this.a[this.a[f]]] !== '=') no('this is not an equation'); return [this.b[f], this.b[c]]; }

  // Go through a term and put something else for some of its parts. `change(t, depth)` gives the
  // new part, t itself if nothing below can change, or -1 to look further.
  rebuild(t, change) {
    const seen = new Map();
    const go = (t, depth) => {
      const r = change(t, depth); if (r !== -1) return r;
      const k = this.kind[t]; if (k !== APP && k !== LAM) return t;
      const key = t * 64 + depth, old = depth < 64 ? seen.get(key) : undefined; if (old !== undefined) return old;
      const u = k === APP ? this.app(go(this.a[t], depth), go(this.b[t], depth)) : this.lam(this.a[t], go(this.b[t], depth + 1));
      if (depth < 64) seen.set(key, u); return u;
    };
    return go(t, 0);
  }
  // the body of a λ with u for its variable (u stands by itself, so nothing in it can be caught)
  open(body, u) { return this.rebuild(body, (t, d) => (this.loose[t] <= d ? t : this.kind[t] === BOUND ? (this.a[t] === d ? u : t) : -1)); }
  // the body of the λ that binds the free variable v in t
  close(t, v) { const bit = this.vars[v]; return this.rebuild(t, (t, d) => (t === v ? this.bound(d) : (this.vars[t] & bit) === 0 ? t : -1)); }
  occurs(v, t) { const bit = this.vars[v], seen = new Set(); const go = (t) => { if (t === v) return true; if ((this.vars[t] & bit) === 0 || seen.has(t)) return false; seen.add(t); const k = this.kind[t]; return k === APP ? go(this.a[t]) || go(this.b[t]) : k === LAM ? go(this.b[t]) : false; }; return go(t); }
  each(t, f) { const seen = new Set(), go = (t) => { if (seen.has(t)) return; seen.add(t); f(t); const k = this.kind[t]; if (k === APP) { go(this.a[t]); go(this.b[t]); } else if (k === LAM) go(this.b[t]); }; go(t); }
  freeVariables(t) { const s = new Set(); this.each(t, (u) => { if (this.kind[u] === VAR) s.add(u); }); return s; }
  typeVariables(t) { const s = new Set(), add = (ty) => this.types[ty].names.forEach((v) => s.add(v)); this.each(t, (u) => { const k = this.kind[u]; if (k === VAR || k === CONST) add(this.b[u]); else if (k === LAM) add(this.a[u]); }); return s; }

  // ---------------------------------------------------------------- theorems

  join(x, y) { if (x === y || !y.length) return x; if (!x.length) return y; const out = []; let i = 0, j = 0; while (i < x.length || j < y.length) { const a = i < x.length ? x[i] : Infinity, b = j < y.length ? y[j] : Infinity; out.push(Math.min(a, b)); if (a <= b) i++; if (b <= a) j++; } return out; }
  made(h, c) { this.steps++; return { h, c }; }
  each_once(h) { return [...new Set(h)].sort((a, b) => a - b); }

  truth() { return this.made([], this.constant('T', this.bool)); }
  // (λx. f x) = f
  eta(f) { const [a] = this.parts(this.ty[this.whole(f)]); return this.made([], this.eq(this.lam(a, this.app(f, this.bound(0))), f)); }
  refl(t) { return this.made([], this.eq(this.whole(t), t)); }
  trans(p, q) { const [a, b] = this.sides(p.c), [b2, c] = this.sides(q.c); if (b !== b2) no('the middle terms differ'); return this.made(this.join(p.h, q.h), this.eq(a, c)); }
  combine(p, q) { const [f, g] = this.sides(p.c), [x, y] = this.sides(q.c); return this.made(this.join(p.h, q.h), this.eq(this.app(f, x), this.app(g, y))); }
  abs(v, p) {
    if (this.kind[v] !== VAR) no('not a variable'); if (p.h.some((t) => this.occurs(v, t))) no('something is assumed of the variable');
    const [a, b] = this.sides(p.c), ty = this.b[v]; return this.made(p.h, this.eq(this.lam(ty, this.close(a, v)), this.lam(ty, this.close(b, v))));
  }
  beta(t) { this.whole(t); const f = this.a[t]; if (this.kind[t] !== APP || this.kind[f] !== LAM) no('not a function applied'); return this.made([], this.eq(t, this.open(this.b[f], this.b[t]))); }
  assume(t) { this.statement(t); return this.made([t], t); }
  equalTruth(p, q) { const [a, b] = this.sides(p.c); if (a !== q.c) no('the statements differ'); return this.made(this.join(p.h, q.h), b); }
  deduct(p, q) { return this.made(this.join(p.h.filter((t) => t !== q.c), q.h.filter((t) => t !== p.c)), this.eq(p.c, q.c)); }
  inst(pairs, p) {
    const s = new Map(); let mask = 0;
    for (const [v, t] of pairs) { if (this.kind[v] !== VAR) no('not a variable'); if (this.ty[this.whole(t)] !== this.b[v]) no('the types differ'); if (!s.has(v)) s.set(v, t); mask |= this.vars[v]; }
    const put = (t) => this.rebuild(t, (t) => (s.has(t) ? s.get(t) : (this.vars[t] & mask) === 0 ? t : -1));
    return this.made(this.each_once(p.h.map(put)), put(p.c));
  }
  instType(pairs, p) {
    const s = new Map(); let mask = 0; for (const [v, t] of pairs) { if (!s.has(v)) s.set(v, t); mask |= 1 << (this.name(v) & 31); }
    const seen = new Map(), go = (t) => {
      if ((this.tvars[t] & mask) === 0) return t; let r = seen.get(t); if (r !== undefined) return r;
      const k = this.kind[t]; r = k === APP ? this.app(go(this.a[t]), go(this.b[t])) : k === LAM ? this.lam(this.substType(this.a[t], s), go(this.b[t])) : this.term(k, this.a[t], this.substType(this.b[t], s)); seen.set(t, r); return r;
    };
    return this.made(this.each_once(p.h.map(go)), go(p.c));
  }

  // ---------------------------------------------------------------- definitions

  fresh(c) { if (this.constants.has(c)) no(`${c} has been defined before`); }

  // a name for a term that speaks of nothing in particular
  define(c, t) {
    this.fresh(c); const ty = this.ty[this.whole(t)]; if (this.vars[t]) no(`${c}: a free variable`);
    for (const v of this.typeVariables(t)) if (!this.types[ty].names.includes(v)) no(`${c}: a type that does not show`);
    this.constants.set(c, ty); return this.made([], this.eq(this.constant(c, ty), t));
  }

  // A type made freely by its makers: `ways(me)` gives [maker, types of its parts] for each. A part is
  // of the new type or has nothing to do with it; and something can be made to begin with.
  datatype(name, vars, ways) {
    if (this.arity.has(name)) no(`${name} is a type already`); if (new Set(vars).size !== vars.length) no('a parameter twice');
    this.arity.set(name, vars.length);
    try {
      const me = this.op(name, vars.map((v) => this.tyVar(v))), list = ways(), mentions = (t) => { const u = this.types[t]; return u.op === name || (u.args || []).some(mentions); };
      if (new Set(list.map(([c]) => c)).size !== list.length) no('a maker twice');
      for (const [c, parts] of list) { this.fresh(c); for (const t of parts) if (t !== me && (mentions(t) || this.types[t].names.some((v) => !vars.includes(v)))) no(`${c}: a part that is not allowed`); }
      if (!list.some(([, parts]) => !parts.includes(me))) no(`${name} would be empty`);
      for (const [c, parts] of list) this.constants.set(c, parts.reduceRight((r, t) => this.fun(t, r), me));
      this.shapes.set(name, { vars, makers: list }); this.steps++;
    } catch (e) { this.arity.delete(name); throw e; }
  }
  // the makers of a type, with the types of their parts there
  makersOf(ty) { const t = this.types[ty], s = t.op && this.shapes.get(t.op); if (!s) no('a type without a shape'); const m = new Map(s.vars.map((v, i) => [v, t.args[i]])); return s.makers.map(([c, parts]) => [c, parts.map((p) => this.substType(p, m))]); }
  // what a maker makes of these variables, which have to fit and to be different
  making(c, parts, ty, vs) {
    if (vs.length !== parts.length || new Set(vs).size !== vs.length || vs.some((v, i) => this.kind[v] !== VAR || this.b[v] !== parts[i])) no(`${c}: the variables do not fit`);
    return vs.reduce((f, v) => this.app(f, v), this.constant(c, parts.reduceRight((r, t) => this.fun(t, r), ty)));
  }

  // A function told by one equation for each maker, f (C x ..) y .. = r, in which f is only used on
  // those x that are of the type itself. `told()` gives the equations, once f is known.
  recursion(f, ty, told) {
    this.fresh(f); const [dom] = this.parts(ty), makers = this.makersOf(dom); this.constants.set(f, ty);
    try {
      const me = this.constant(f, ty), eqs = told(), fname = this.name(f); if (eqs.length !== makers.length) no(`${f}: one equation for each maker`);
      eqs.forEach((e, i) => {
        this.statement(e); const [l, r] = this.sides(e), [c, parts] = makers[i]; let t = l; const args = []; while (this.kind[t] === APP) { args.unshift(this.b[t]); t = this.a[t]; }
        if (t !== me || !args.length) no(`${f}: an equation must begin with the function`);
        let m = args[0]; const xs = []; while (this.kind[m] === APP) { xs.unshift(this.b[m]); m = this.a[m]; }
        const ys = args.slice(1), all = [...xs, ...ys]; if (this.making(c, parts, dom, xs) !== args[0] || new Set(all).size !== all.length || ys.some((v) => this.kind[v] !== VAR)) no(`${f}: the equation for ${c} has the wrong form`);
        for (const v of this.freeVariables(r)) if (!all.includes(v)) no(`${f}: a variable from nowhere`);
        for (const v of this.typeVariables(r)) if (!this.types[ty].names.includes(v)) no(`${f}: a type that does not show`);
        const careful = (t) => { const k = this.kind[t]; if (k === APP) { if (this.a[t] === me && xs.includes(this.b[t]) && this.b[this.b[t]] === dom) return; careful(this.a[t]); careful(this.b[t]); } else if (k === LAM) careful(this.b[t]); else if (k === CONST && this.a[t] === fname) no(`${f}: it uses itself on something that is not a part`); };
        careful(r);
      });
      return eqs.map((e) => this.made([], e));
    } catch (e) { this.constants.delete(f); throw e; }
  }

  // What holds of all that the makers make, if it holds of their parts, holds of everything.
  induction(p, cases, x) {
    this.statement(this.app(p, x)); if (this.kind[p] !== LAM) no('the property must be a λ');
    const ty = this.a[p], holds = (t) => this.open(this.b[p], t), makers = this.makersOf(ty); if (cases.length !== makers.length) no('a case is missing'); let h = [];
    makers.forEach(([c, parts], i) => {
      const [vs, th] = cases[i]; if (th.c !== holds(this.making(c, parts, ty, vs))) no(`the case for ${c} shows something else`);
      const given = new Set(vs.filter((v) => this.b[v] === ty).map(holds)), rest = th.h.filter((t) => !given.has(t));
      for (const v of vs) if (this.occurs(v, p) || rest.some((t) => this.occurs(v, t))) no('something is assumed of a part');
      h = this.join(h, rest);
    });
    return this.made(h, holds(x));
  }

  // ---------------------------------------------------------------- writing, for whoever wants to look

  show(t, around = []) {
    switch (this.kind[t]) {
      case VAR: case CONST: return this.nameOf[this.a[t]];
      case BOUND: return around[around.length - 1 - this.a[t]] ?? '?';
      case LAM: { const x = 'v' + around.length; return `(λ${x}. ${this.show(this.b[t], [...around, x])})`; }
      default: { const x = this.show(this.b[t], around); return `${this.show(this.a[t], around)} ${this.kind[this.b[t]] === APP ? `(${x})` : x}`; }
    }
  }
}
