// stage0: translates Sarsen to JavaScript, ignoring types.
//
// This exists only to run the real compiler (written in Sarsen) before the real compiler
// exists. It shares no code with it. The parser below defines the grammar; the Sarsen
// parser in src/ follows it construct by construct.
//
// Layout is driven by the parser: an expression ends at the first token that begins a line
// at or left of the current block's column. A block opens after `=`, `->`, `then`, `else`,
// `do`, `with`, `try` when the next token begins a new line further right.
'use strict';
import { encode } from '../host/codepage.js';

const KEYWORDS = new Set(['type', 'abstract', 'let', 'mut', 'if', 'then', 'else', 'match', 'with', 'when', 'try', 'for', 'to', 'downto', 'while', 'do', 'as', 'alias']);
const SYMBOLS = ['.&.', '.|.', '.^.', '>>>', '<<', '>>', '->', '<-', ':=', '==', '!=', '<=', '>=', '&&', '||', '|>', '<|', '::', '++', '.[', '+', '-', '*', '/', '%', '<', '>', '=', '|', ':', ';', ',', '(', ')', '[', ']', '{', '}', '.', '!', '\\', '^', '_'];
const PREC = { '<|': [1, 'r'], '|>': [2, 'l'], '||': [3, 'r'], '&&': [4, 'r'], '==': [5, 'n'], '!=': [5, 'n'], '<': [5, 'n'], '<=': [5, 'n'], '>': [5, 'n'], '>=': [5, 'n'], '::': [6, 'r'], '++': [6, 'r'], '^': [6, 'r'], '.|.': [7, 'l'], '.^.': [8, 'l'], '.&.': [9, 'l'], '<<': [10, 'l'], '>>': [10, 'l'], '>>>': [10, 'l'], '+': [11, 'l'], '-': [11, 'l'], '*': [12, 'l'], '/': [12, 'l'], '%': [12, 'l'] };

export class SyntaxErr extends Error {}

export function lex(text, file) {
  const src = encode(text), toks = [];
  let i = 0, line = 1, start = 0, bol = true;
  const err = (m) => { throw new SyntaxErr(`${file}:${line}:${i - start + 1}: ${m}`); };
  const isLower = (c) => (c >= 'a' && c <= 'z') || c === '_';
  const isIdent = (c) => (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c === '_' || c === "'";
  let sp = true;
  const push = (k, v, at) => { toks.push({ k, v, pos: at, line, col: at - start + 1, bol, sp }); bol = false; sp = false; };
  const escape = () => {
    const c = src[i++];
    if (c === 'n') return '\n'; if (c === 't') return '\t'; if (c === '0') return '\0';
    if (c === 'x') { const h = src.slice(i, i + 2); i += 2; return String.fromCharCode(parseInt(h, 16)); }
    return c;
  };
  while (i < src.length) {
    const c = src[i];
    if (c === '\n') { i++; line++; start = i; bol = true; sp = true; continue; }
    if (c === ' ' || c === '\r') { i++; sp = true; continue; }
    if (c === '-' && src[i + 1] === '-') { while (i < src.length && src[i] !== '\n') i++; continue; }
    const at = i;
    if (isLower(c) && !(c === '_' && !isIdent(src[i + 1] || ' '))) { while (isIdent(src[i] || ' ')) i++; const w = src.slice(at, i); push(KEYWORDS.has(w) ? 'kw' : 'id', w, at); continue; }
    if (c >= 'A' && c <= 'Z') { while (isIdent(src[i] || ' ')) i++; push('con', src.slice(at, i), at); continue; }
    if (c >= '0' && c <= '9') {
      if (c === '0' && src[i + 1] === 'x') { i += 2; while (/[0-9a-fA-F_]/.test(src[i] || ' ')) i++; push('int', Number(src.slice(at, i).replace(/_/g, '')) | 0, at); } else { while (/[0-9_]/.test(src[i] || ' ')) i++; push('int', Number(src.slice(at, i).replace(/_/g, '')) | 0, at); }
      continue;
    }
    if (c === '"') { i++; let s = ''; for (;;) { if (i >= src.length || src[i] === '\n') err('unterminated string'); const d = src[i++]; if (d === '"') break; s += d === '\\' ? escape() : d; } push('str', s, at); continue; }
    if (c === "'") { i++; let d = src[i++]; if (d === '\\') d = escape(); if (src[i++] !== "'") err('bad character literal'); push('int', d.charCodeAt(0), at); toks[toks.length - 1].chr = true; continue; }
    const s = SYMBOLS.find((x) => src.startsWith(x, i));
    if (!s) err(`unexpected character '${c}'`);
    i += s.length; push('op', s, at);
  }
  bol = true; toks.push({ k: 'eof', v: 'end of file', pos: i, line: line + 1, col: 0, bol: true, sp: true });
  return toks;
}

export function parse(text, file) {
  const toks = lex(text, file);
  let p = 0, indent = 1;
  const peek = () => toks[p];
  const is = (v) => { const t = toks[p]; return t.v === v && (t.k === 'op' || t.k === 'kw'); };
  const err = (m, t = peek()) => { throw new SyntaxErr(`${file}:${t.line}:${t.col}: ${m}`); };
  const next = () => toks[p++];
  const expect = (v) => { if (!is(v)) err(`expected '${v}' but found '${peek().v}'`); return next(); };
  const stop = (t) => t.k === 'eof' || (t.bol && t.col <= indent);
  const node = (k, t, o) => ({ k, pos: t.pos, line: t.line, ...o });
  const ident = () => { const t = next(); if (t.k !== 'id') err(`expected a name but found '${t.v}'`, t); return t.v; };

  // ---- types (kept for syntax checking only)
  const atype = () => {
    const t = next();
    if (t.k === 'con' || t.k === 'id') return { k: 'ty', name: t.v, args: [] };
    if (t.v === '(') { if (is(')')) { next(); return { k: 'ty', name: 'Unit', args: [] }; } const ts = [type()]; while (is(',')) { next(); ts.push(type()); } expect(')'); return ts.length === 1 ? ts[0] : { k: 'tup', args: ts }; }
    err(`expected a type but found '${t.v}'`, t);
  };
  const typeStart = (t) => !stop(t) && (t.k === 'con' || t.k === 'id' || (t.k === 'op' && t.v === '('));
  const btype = () => { const t = peek(); if (t.k !== 'con') return atype(); next(); const args = []; while (typeStart(peek())) args.push(atype()); return { k: 'ty', name: t.v, args }; };
  const type = () => { const a = btype(); if (is('->')) { next(); return { k: 'fun', a, b: type() }; } return a; };

  // ---- patterns
  const patStart = (t) => !stop(t) && (t.k === 'id' || t.k === 'con' || t.k === 'int' || t.k === 'str' || (t.k === 'op' && ['(', '[', '_'].includes(t.v)));
  const apat = () => {
    const t = next();
    if (t.k === 'id') return node('pvar', t, { name: t.v });
    if (t.k === 'con') return node('pcon', t, { name: t.v, args: [] });
    if (t.k === 'int') return node('pint', t, { v: t.v });
    if (t.k === 'str') return node('pstr', t, { v: t.v });
    if (t.v === '_') return node('pany', t, {});
    if (t.v === '-' && peek().k === 'int') return node('pint', t, { v: -next().v | 0 });
    if (t.v === '(') {
      if (is(')')) { next(); return node('pany', t, {}); }
      const one = () => { const q = pat(); if (is(':')) { next(); type(); } return q; };
      const ps = [one()]; while (is(',')) { next(); ps.push(one()); }
      expect(')'); return ps.length === 1 ? ps[0] : node('ptup', t, { args: ps });
    }
    if (t.v === '[') { const ps = []; while (!is(']')) { ps.push(pat()); if (is(',')) next(); } next(); return ps.reduceRight((r, q) => node('pcon', t, { name: 'Cons', args: [q, r] }), node('pcon', t, { name: 'Nil', args: [] })); }
    err(`expected a pattern but found '${t.v}'`, t);
  };
  const pat = () => { const t = peek(); let q = cons(); if (is('as')) { next(); q = node('pas', t, { p: q, name: ident() }); } return q; };
  const cons = () => {
    let t = peek(), q;
    if (t.k === 'con') { next(); const args = []; while (patStart(peek())) args.push(apat()); q = node('pcon', t, { name: t.v, args }); } else q = apat();
    if (is('::')) { next(); q = node('pcon', t, { name: 'Cons', args: [q, cons()] }); }
    return q;
  };

  // ---- blocks and statements
  const closer = (t) => (t.k === 'kw' && ['then', 'else', 'with', 'do', 'when', 'to', 'downto', 'as'].includes(t.v)) || (t.k === 'op' && [')', ']', '}', ',', '|'].includes(t.v));
  const seq = (t, stmts) => {
    if (stmts.length === 1 && stmts[0].k !== 'let' && stmts[0].k !== 'letfn') return stmts[0];
    const last = stmts[stmts.length - 1]; if (last.k === 'let' || last.k === 'letfn') err('a block must end with an expression', t);
    return node('seq', t, { stmts });
  };
  const block = (absorb = false) => {
    const t = peek();
    if (t.bol) {
      if (t.k === 'eof' || t.col <= indent) err('expected an indented block', t);
      const save = indent; indent = t.col; const stmts = [];
      for (;;) {
        stmts.push(stmt());
        const u = peek();
        if (is(';') && !(u.bol && u.col < indent)) { next(); continue; }
        if (u.k !== 'eof' && u.bol && u.col === indent && !closer(u)) continue;
        if (u.k !== 'eof' && u.bol && u.col > indent) err(`unexpected '${u.v}'`);
        break;
      }
      indent = save; return seq(t, stmts);
    }
    const stmts = [stmt()];
    if (absorb) while (is(';') && !stop(peek())) { next(); stmts.push(stmt()); }
    return seq(t, stmts);
  };
  const stmt = () => {
    const t = peek();
    if (is('let')) {
      next();
      if (is('mut')) { next(); const name = ident(); expect('='); return node('let', t, { p: node('pvar', t, { name }), mut: true, e: block() }); }
      const n = toks[p + 1];
      if (peek().k === 'id' && !(n.k === 'op' && ['=', ',', '::', ':'].includes(n.v)) && !(n.k === 'kw')) {
        const name = ident(), ps = []; while (!is('=')) ps.push(apat()); next();
        return node('letfn', t, { name, ps, e: block() });
      }
      const q = pat(); if (is(':')) { next(); type(); } expect('='); return node('let', t, { p: q, e: block() });
    }
    if (is('for')) {
      next(); const name = ident(); expect('='); const a = expr(); const down = is('downto'); if (!down && !is('to')) err("expected 'to'"); next(); const b = expr(); expect('do');
      return node('for', t, { name, a, b, down, e: block(true) });
    }
    if (is('while')) { next(); const c = expr(); expect('do'); return node('while', t, { c, e: block(true) }); }
    const e = expr();
    if (is('<-') && !stop(peek())) { next(); const v = block(); if (e.k === 'var') return node('set', t, { name: e.name, e: v }); if (e.k === 'dot') return node('setdot', t, { o: e.o, f: e.f, e: v }); if (e.k === 'idx') return node('setidx', t, { o: e.o, i: e.i, e: v }); err('cannot assign to this', t); }
    if (is(':=') && !stop(peek())) { next(); return node('setref', t, { r: e, e: block() }); }
    return e;
  };

  // ---- expressions
  const expr = () => opexpr(1);
  const opexpr = (min) => {
    let l;
    if (is('-')) { const t = next(); const r = opexpr(13); l = r.k === 'int' ? node('int', t, { v: -r.v | 0 }) : node('neg', t, { e: r }); } else l = app();
    for (;;) {
      const t = peek(); if (t.k !== 'op') break;
      const pr = PREC[t.v]; if (!pr || pr[0] < min) break;
      if (t.bol && t.col <= indent && !(t.col === indent && indent > 1 && t.v !== '-')) break;
      next();
      const r = opexpr(pr[1] === 'r' ? pr[0] : pr[0] + 1);
      l = t.v === '|>' ? apply(r, [l], t) : t.v === '<|' ? apply(l, [r], t) : node('op', t, { op: t.v, a: l, b: r });
      if (pr[1] === 'n') min = Math.max(min, 1);
    }
    return l;
  };
  const apply = (f, args, t) => (f.k === 'app' ? node('app', f, { line: f.line, pos: f.pos, f: f.f, args: [...f.args, ...args] }) : node('app', t || f, { f, args }));
  const atomStart = (t) => !stop(t) && (['id', 'con', 'int', 'str'].includes(t.k) || (t.k === 'op' && ['(', '[', '{', '!', '\\'].includes(t.v)));
  const app = () => {
    const t = peek();
    if (is('if')) {
      next(); const c = block(); if (!is('then')) err("expected 'then'"); next(); const a = block(); let b = null;
      if (is('else') && !(peek().bol && peek().col < indent)) { next(); b = block(); }
      return node('if', t, { c, a, b });
    }
    if (is('match')) { next(); const e = expr(); expect('with'); return node('match', t, { e, arms: arms() }); }
    if (is('try')) { next(); const e = block(); expect('with'); return node('try', t, { e, arms: arms() }); }
    const f = atom(); const args = [];
    while (atomStart(peek())) args.push(atom());
    return args.length ? node('app', t, { f, args }) : f;
  };
  const arms = () => {
    const out = [], t = peek();
    const arm = () => { const u = peek(); const q = pat(); let g = null; if (is('when')) { next(); g = expr(); } expect('->'); out.push({ p: q, g, e: block(true), line: u.line }); };
    if (t.bol) {
      if (t.col < indent || (t.col === indent && !is('|'))) err('expected match arms', t);
      const save = indent; indent = t.col;
      for (;;) { if (is('|')) next(); arm(); const u = peek(); if (u.k !== 'eof' && u.bol && u.col === indent && !(closer(u) && u.v !== '|')) continue; break; }
      indent = save;
    } else { if (is('|')) next(); arm(); while (is('|') && !stop(peek())) { next(); arm(); } }
    return out;
  };
  const atom = () => {
    let t = next(), e;
    if (t.k === 'id') e = node('var', t, { name: t.v });
    else if (t.k === 'con') e = node('con', t, { name: t.v });
    else if (t.k === 'int') e = node('int', t, { v: t.v });
    else if (t.k === 'str') e = node('str', t, { v: t.v });
    else if (t.v === '!') return node('get', t, { e: atom() });
    else if (t.v === '\\') { const ps = []; while (!is('->')) ps.push(apat()); next(); return node('fn', t, { ps, e: block(true) }); } else if (t.v === '(') {
      if (is(')')) { next(); e = node('int', t, { v: 0 }); } else if (peek().k === 'op' && PREC[peek().v] && toks[p + 1].v === ')' && toks[p + 1].k === 'op') { const op = next().v; next(); e = node('fn', t, { ps: [node('pvar', t, { name: 'a' }), node('pvar', t, { name: 'b' })], e: node('op', t, { op, a: node('var', t, { name: 'a' }), b: node('var', t, { name: 'b' }) }) }); } else {
        const first = stmt();
        if (is(',')) { const es = [first]; while (is(',')) { next(); es.push(expr()); } e = node('tup', t, { es }); } else if (is(':')) { next(); type(); e = first; } else { const ss = [first]; while (is(';')) { next(); ss.push(stmt()); } e = seq(t, ss); }
        expect(')');
      }
    } else if (t.v === '[') { const es = []; while (!is(']')) { es.push(expr()); if (is(',')) next(); else if (!is(']')) err(`expected ',' or ']' but found '${peek().v}'`); } next(); e = node('list', t, { es }); } else if (t.v === '{') {
      const n = toks[p + 1];
      if (peek().k === 'id' && n.k === 'op' && ['=', ',', '}'].includes(n.v)) e = node('rec', t, { fs: fields() });
      else { const o = expr(); expect('with'); e = node('upd', t, { o, fs: fields() }); }
    } else err(`unexpected '${t.v}'`, t);
    for (;;) {
      const u = peek();
      if (u.k !== 'op' || u.sp) break;
      if (u.v === '.') { next(); e = node('dot', u, { o: e, f: ident() }); } else if (u.v === '.[') { next(); const i = expr(); expect(']'); e = node('idx', u, { o: e, i }); } else break;
    }
    return e;
  };
  const fields = () => { const fs = []; for (;;) { const t = peek(), f = ident(); if (is('=')) { next(); fs.push([f, expr()]); } else fs.push([f, node('var', t, { name: f })]); if (is(',')) { next(); continue; } expect('}'); return fs; } };

  // ---- declarations
  const decls = [];
  while (peek().k !== 'eof') {
    const t = peek(); indent = 1;
    if (t.col !== 1 || !t.bol) err(`unexpected '${t.v}'`);
    if (is('type')) {
      next(); let abs = false; if (is('abstract')) { next(); abs = true; }
      const n = next(); if (n.k !== 'con') err('expected a type name', n); const vars = []; while (peek().k === 'id') vars.push(next().v); expect('=');
      if (is('{')) { next(); const fs = []; for (;;) { if (is('}')) break; if (is('mut')) next(); const f = ident(); expect(':'); type(); fs.push(f); if (is(',')) next(); } expect('}'); decls.push(node('record', t, { name: n.v, fs, file })); } else {
        const cons = []; if (is('|')) next();
        for (;;) { const c = next(); if (c.k !== 'con') err('expected a constructor', c); let ar = 0; while (typeStart(peek())) { atype(); ar++; } cons.push({ name: c.v, arity: ar }); if (is('|')) { next(); continue; } break; }
        decls.push(node('data', t, { name: n.v, cons, file, abs }));
      }
    } else if (is('alias')) {
      next(); const n = next(); if (n.k !== 'con') err('expected a type name', n); while (peek().k === 'id') next(); expect('='); type();
    } else if (t.k === 'id') {
      next();
      if (is(':')) { next(); type(); decls.push(node('sig', t, { name: t.v, file })); } else { const ps = []; while (!is('=')) ps.push(apat()); next(); decls.push(node('def', t, { name: t.v, ps, e: block(), file })); }
    } else err(`unexpected '${t.v}' at top level`);
    if (peek().k !== 'eof' && !(peek().bol && peek().col === 1)) err(`unexpected '${peek().v}'`);
  }
  return decls;
}

// ---------------------------------------------------------------- JavaScript generation

const mangle = (n) => '$' + n.replace(/'/g, '$q');

export function generate(decls, builtins) {
  const cons = new Map([['False', { k: 'bool', v: false, arity: 0 }], ['True', { k: 'bool', v: true, arity: 0 }], ['Nil', { tag: 0, arity: 0 }], ['Cons', { tag: 1, arity: 2 }]]);
  const globals = new Map();
  for (const n in builtins) globals.set(n, builtins[n]);
  for (const d of decls) {
    if (d.k === 'data') d.cons.forEach((c, i) => { if (cons.has(c.name) && !['Bool', 'List'].includes(d.name)) throw new SyntaxErr(`${d.file}:${d.line}: constructor ${c.name} defined twice`); if (!cons.has(c.name)) cons.set(c.name, { tag: i, arity: c.arity }); });
    if (d.k === 'def') { if (globals.has(d.name)) throw new SyntaxErr(`${d.file}:${d.line}: ${d.name} defined twice`); globals.set(d.name, d.ps.length || (d.e.k === 'fn' ? 0 : 0)); }
  }
  let tmp = 0, file = '', refs = null;
  const mutable = new Set();                              // JavaScript names of `let mut` variables
  const fresh = (p = 't') => `${p}$${tmp++}`;
  const fail = (n, m) => { throw new SyntaxErr(`${file}:${n.line}: ${m}`); };

  // env: Map name -> {js, arity}
  const gen = (d) => {
    file = d.file; refs = new Set(); let out = [];
    const emit = (s) => out.push(s);
    const capture = (f) => { const save = out; out = []; f(); const r = out; out = save; return r; };
    const lookup = (env, n) => {
      const l = env.get(n.name); if (l) return l;
      if (globals.has(n.name)) { refs.add(n.name); return { js: mangle(n.name), arity: globals.get(n.name) }; }
      fail(n, `unknown name ${n.name}`);
    };
    // Evaluate several expressions left to right. If a later one needs statements, the
    // values of earlier ones are saved first (a plain name is safe unless it is mutable).
    const settled = (x) => /^[-\w$]+$/.test(x) && !mutable.has(x);
    const many = (es, env) => {
      const rs = [];
      for (const e of es) {
        const at = out.length; const r = expr(e, env);
        if (out.length > at) { const pre = []; rs.forEach((x, i) => { if (!settled(x)) { const t = fresh(); pre.push(`const ${t}=${x};`); rs[i] = t; } }); out.splice(at, 0, ...pre); }
        rs.push(r);
      }
      return rs;
    };
    const call = (f, args, n) => {
      if (f.arity === undefined || f.arity === 0) return `ap${args.length}(${[f.js, ...args].join(',')})`;
      if (args.length === f.arity) return `${f.js}(${args.join(',')})`;
      if (args.length < f.arity) return `pa(${[f.js, ...args].join(',')})`;
      return `ap${args.length - f.arity}(${f.js}(${args.slice(0, f.arity).join(',')}),${args.slice(f.arity).join(',')})`;
    };
    const con = (name, args, n) => {
      const c = cons.get(name); if (!c) fail(n, `unknown constructor ${name}`);
      if (c.k === 'bool') return String(c.v);
      if (args.length === c.arity) return c.arity ? `{t:${c.tag},${args.map((a, i) => `f${i}:${a}`).join(',')}}` : `K${c.tag}`;
      const ps = Array.from({ length: c.arity - args.length }, (_, i) => 'x' + i);
      const keep = args.map((a) => { const t = fresh(); emit(`const ${t}=${a};`); return t; });
      return `((${ps.join(',')})=>({t:${c.tag},${[...keep, ...ps].map((a, i) => `f${i}:${a}`).join(',')}}))`;
    };
    const func = (ps, e, env, self) => {
      const names = ps.map((p) => (p.k === 'pvar' ? mangle(p.name) + '$' + tmp++ : fresh('p')));
      const env2 = new Map(env);
      const label = self ? { name: self, args: names, used: false, label: fresh('L') } : null;
      const inner = capture(() => {
        const locals = label ? names.map((n) => n + 'l') : names;
        ps.forEach((p, i) => { if (p.k === 'pvar') env2.set(p.name, { js: locals[i] }); });
        ps.forEach((p, i) => { if (p.k !== 'pvar') { const f = fresh('L'); bindIrrefutable(p, locals[i], env2); } });
        tail(e, env2, label);
      });
      if (label && label.used) return `(${names.join(',')}){${label.label}:for(;;){const ${names.map((n) => `${n}l=${n}`).join(',')};${inner.join('')}}}`;
      if (label) return `(${names.join(',')}){const ${names.map((n) => `${n}l=${n}`).join(',')};${inner.join('')}}`;
      return `(${names.join(',')}){${inner.join('')}}`;
    };
    const bindIrrefutable = (p, v, env) => test(p, v, env, () => `fail("pattern ${file}:${p.line}");`);
    // emit checks and bindings for pattern p against js variable v; onFail() gives the failing statement
    const test = (p, v, env, onFail) => {
      switch (p.k) {
        case 'pany': return;
        case 'pvar': { const js = mangle(p.name) + '$' + tmp++; emit(`const ${js}=${v};`); env.set(p.name, { js }); return; }
        case 'pas': { const js = mangle(p.name) + '$' + tmp++; emit(`const ${js}=${v};`); env.set(p.name, { js }); test(p.p, js, env, onFail); return; }
        case 'pint': emit(`if(${v}!==${p.v})${onFail()}`); return;
        case 'pstr': emit(`if(${v}!==${JSON.stringify(p.v)})${onFail()}`); return;
        case 'ptup': p.args.forEach((q, i) => sub(q, `${v}[${i}]`, env, onFail)); return;
        case 'pcon': {
          const c = cons.get(p.name); if (!c) fail(p, `unknown constructor ${p.name}`);
          if (c.arity !== p.args.length) fail(p, `constructor ${p.name} takes ${c.arity} arguments`);
          if (c.k === 'bool') { emit(`if(${v}!==${c.v})${onFail()}`); return; }
          emit(`if(${v}.t!==${c.tag})${onFail()}`); p.args.forEach((q, i) => sub(q, `${v}.f${i}`, env, onFail)); return;
        }
        default: fail(p, 'bad pattern');
      }
    };
    const sub = (q, js, env, onFail) => { if (q.k === 'pany') return; if (q.k === 'pvar') { test(q, js, env, onFail); return; } const t = fresh(); emit(`const ${t}=${js};`); test(q, t, env, onFail); };
    // run f for each arm; finish(e, env) emits code that ends the arm
    const arms = (v, as, env, finish, done, otherwise) => {
      for (const a of as) {
        const l = fresh('A'), env2 = new Map(env);
        const code = capture(() => { test(a.p, v, env2, () => `break ${l};`); if (a.g) { const g = expr(a.g, env2); emit(`if(!(${g}))break ${l};`); } finish(a.e, env2); });
        emit(`${l}:{${code.join('')}${done ? `break ${done};` : ''}}`);
      }
      emit(otherwise);
    };
    const stmtLet = (s, env) => {
      if (s.k === 'letfn') { const js = mangle(s.name) + '$' + tmp++; env.set(s.name, { js, arity: s.ps.length }); emit(`const ${js}=function${func(s.ps, s.e, env, s.name)};`); return; }
      if (s.mut) { const js = mangle(s.p.name) + '$' + tmp++; const v = expr(s.e, env); emit(`let ${js}=${v};`); mutable.add(js); env.set(s.p.name, { js, mut: true }); return; }
      const v = expr(s.e, env);
      if (s.p.k === 'pany') { emit(`(${v});`); return; }
      if (s.p.k === 'pvar') { test(s.p, v, env, null); return; }
      const t = fresh(); emit(`const ${t}=${v};`); bindIrrefutable(s.p, t, env);
    };
    // statements for effect
    const effect = (e, env) => {
      switch (e.k) {
        case 'seq': { const env2 = new Map(env); const c = capture(() => e.stmts.forEach((s) => (s.k === 'let' || s.k === 'letfn' ? stmtLet(s, env2) : effect(s, env2)))); emit(`{${c.join('')}}`); return; }
        case 'if': { const c = expr(e.c, env); const a = capture(() => effect(e.a, env)), b = e.b ? capture(() => effect(e.b, env)) : []; emit(`if(${c}){${a.join('')}}${b.length ? `else{${b.join('')}}` : ''}`); return; }
        case 'match': { const v = fresh(), x = expr(e.e, env), l = fresh('M'); const c = capture(() => arms(v, e.arms, env, effect, l, `fail("no match ${file}:${e.line}");`)); emit(`const ${v}=${x};${l}:{${c.join('')}}`); return; }
        case 'for': {
          const a = expr(e.a, env), b = expr(e.b, env), i = fresh('i'), lim = fresh('n'), env2 = new Map(env); env2.set(e.name, { js: i + 'l' });
          const c = capture(() => effect(e.e, env2)); emit(`for(let ${i}=${a},${lim}=${b};${i}${e.down ? '>=' : '<='}${lim};${i}${e.down ? '--' : '++'}){const ${i}l=${i};${c.join('')}}`); return;
        }
        case 'while': { const c = capture(() => { const g = expr(e.c, env); emit(`if(!(${g}))break;`); effect(e.e, env); }); emit(`for(;;){${c.join('')}}`); return; }
        case 'set': { const l = env.get(e.name); if (!l || !l.mut) fail(e, `${e.name} is not a mutable variable`); const v = expr(e.e, env); emit(`${l.js}=${v};`); return; }
        case 'setdot': { const [o, v] = many([e.o, e.e], env); emit(`${o}.${mangle(e.f)}=${v};`); return; }
        case 'setidx': { const [o, i, v] = many([e.o, e.i, e.e], env); emit(`aset(${o},${i},${v});`); return; }
        case 'setref': { const [r, v] = many([e.r, e.e], env); emit(`${r}.v=${v};`); return; }
        default: { const v = expr(e, env); if (!/^[-\w$]+$/.test(v)) emit(`(${v});`); }
      }
    };
    const STATEMENTS = ['for', 'while', 'set', 'setdot', 'setidx', 'setref'];
    // code that returns the value of e
    const tail = (e, env, label) => {
      switch (e.k) {
        case 'seq': { const env2 = new Map(env); e.stmts.slice(0, -1).forEach((s) => (s.k === 'let' || s.k === 'letfn' ? stmtLet(s, env2) : effect(s, env2))); tail(e.stmts[e.stmts.length - 1], env2, env2.get(label && label.name) === env.get(label && label.name) ? label : null); return; }
        case 'if': { const c = expr(e.c, env); const a = capture(() => tail(e.a, env, label)), b = capture(() => (e.b ? tail(e.b, env, label) : emit('return 0;'))); emit(`if(${c}){${a.join('')}}else{${b.join('')}}`); return; }
        case 'match': { const v = fresh(), x = expr(e.e, env); emit(`const ${v}=${x};`); arms(v, e.arms, env, (b, env2) => tail(b, env2, label && env2.get(label.name) === env.get(label.name) ? label : null), null, `return fail("no match ${file}:${e.line}");`); return; }
        case 'app':
          if (label && e.f.k === 'var' && e.f.name === label.name && e.args.length === label.args.length && (!env.get(label.name) || env.get(label.name).arity !== undefined)) {
            const as = many(e.args, env); label.used = true;
            const ts = as.map(() => fresh()); emit(`const ${ts.map((t, i) => `${t}=${as[i]}`).join(',')};${ts.map((t, i) => `${label.args[i]}=${t};`).join('')}continue ${label.label};`); return;
          }
        // falls through
        default:
          if (STATEMENTS.includes(e.k)) { effect(e, env); emit('return 0;'); return; }
          emit(`return ${expr(e, env)};`);
      }
    };
    const into = (v, e, env) => {                            // assign value of e to js variable v
      switch (e.k) {
        case 'seq': { const env2 = new Map(env); const c = capture(() => { e.stmts.slice(0, -1).forEach((s) => (s.k === 'let' || s.k === 'letfn' ? stmtLet(s, env2) : effect(s, env2))); into(v, e.stmts[e.stmts.length - 1], env2); }); emit(`{${c.join('')}}`); return; }
        case 'if': { const c = expr(e.c, env); const a = capture(() => into(v, e.a, env)), b = capture(() => (e.b ? into(v, e.b, env) : emit(`${v}=0;`))); emit(`if(${c}){${a.join('')}}else{${b.join('')}}`); return; }
        case 'match': { const w = fresh(), x = expr(e.e, env), l = fresh('M'); const c = capture(() => arms(w, e.arms, env, (b, env2) => into(v, b, env2), l, `fail("no match ${file}:${e.line}");`)); emit(`const ${w}=${x};${l}:{${c.join('')}}`); return; }
        case 'try': {
          const x = fresh(), l = fresh('M'); const a = capture(() => into(v, e.e, env)), h = capture(() => arms(x, e.arms, env, (b, env2) => into(v, b, env2), l, `throw ${x}e;`));
          emit(`try{${a.join('')}}catch(${x}e){const ${x}=caught(${x}e);${l}:{${h.join('')}}}`); return;
        }
        default: if (STATEMENTS.includes(e.k)) { effect(e, env); emit(`${v}=0;`); return; } emit(`${v}=${expr(e, env)};`);
      }
    };
    const BIN = { '+': (a, b) => `(${a}+${b}|0)`, '-': (a, b) => `(${a}-${b}|0)`, '*': (a, b) => `Math.imul(${a},${b})`, '/': (a, b) => `idiv(${a},${b})`, '%': (a, b) => `imod(${a},${b})`, '==': (a, b) => `eq(${a},${b})`, '!=': (a, b) => `!eq(${a},${b})`, '<': (a, b) => `(${a}<${b})`, '<=': (a, b) => `(${a}<=${b})`, '>': (a, b) => `(${a}>${b})`, '>=': (a, b) => `(${a}>=${b})`, '::': (a, b) => `{t:1,f0:${a},f1:${b}}`, '++': (a, b) => `append(${a},${b})`, '^': (a, b) => `(${a}+${b})`, '.|.': (a, b) => `(${a}|${b})`, '.^.': (a, b) => `(${a}^${b})`, '.&.': (a, b) => `(${a}&${b})`, '<<': (a, b) => `(${a}<<${b})`, '>>': (a, b) => `(${a}>>${b})`, '>>>': (a, b) => `(${a}>>>${b}|0)` };
    const expr = (e, env) => {
      switch (e.k) {
        case 'int': return e.v < 0 ? `(${e.v})` : String(e.v);
        case 'str': return JSON.stringify(e.v);
        case 'var': return lookup(env, e).js;
        case 'con': return con(e.name, [], e);
        case 'neg': return `(-${expr(e.e, env)}|0)`;
        case 'get': return `${expr(e.e, env)}.v`;
        case 'tup': return `[${many(e.es, env).join(',')}]`;
        case 'list': return many(e.es, env).reduceRight((r, x) => `{t:1,f0:${x},f1:${r}}`, 'K0');
        case 'rec': { const vs = many(e.fs.map((f) => f[1]), env); return `{${vs.map((v, i) => `${mangle(e.fs[i][0])}:${v}`).join(',')}}`; }
        case 'upd': { const vs = many([e.o, ...e.fs.map((f) => f[1])], env); return `{...${vs[0]},${vs.slice(1).map((v, i) => `${mangle(e.fs[i][0])}:${v}`).join(',')}}`; }
        case 'dot': return `${expr(e.o, env)}.${mangle(e.f)}`;
        case 'idx': { const [o, i] = many([e.o, e.i], env); return `aget(${o},${i})`; }
        case 'fn': return `(function${func(e.ps, e.e, env, null)})`;
        case 'app': {
          if (e.f.k === 'con') return con(e.f.name, many(e.args, env), e.f);
          if (e.f.k === 'var') { const f = lookup(env, e.f); return call(f, many(e.args, env), e); }
          const [f, ...as] = many([e.f, ...e.args], env); return call({ js: f }, as, e);
        }
        case 'op': {
          if (e.op === '&&' || e.op === '||') {
            const a = expr(e.a, env); let b; const c = capture(() => { b = expr(e.b, env); });
            if (!c.length) return `(${a}${e.op}${b})`;
            const v = fresh(); emit(`let ${v}=${a};if(${e.op === '&&' ? '' : '!'}${v}){${c.join('')}${v}=${b};}`); return v;
          }
          const [a, b] = many([e.a, e.b], env); return BIN[e.op](a, b);
        }
        case 'if': {
          const c = expr(e.c, env); let a, b; const ca = capture(() => { a = expr(e.a, env); }), cb = capture(() => { b = e.b ? expr(e.b, env) : '0'; });
          if (!ca.length && !cb.length) return `(${c}?${a}:${b})`;
          const v = fresh(); emit(`let ${v};if(${c}){${ca.join('')}${v}=${a};}else{${cb.join('')}${v}=${b};}`); return v;
        }
        case 'seq': case 'match': case 'try': { const v = fresh(); emit(`let ${v};`); into(v, e, env); return v; }
        default: if (STATEMENTS.includes(e.k)) { effect(e, env); return '0'; } fail(e, `cannot generate ${e.k}`);
      }
    };
    const env = new Map(); let text;
    if (d.ps.length) text = `function ${mangle(d.name)}${func(d.ps, d.e, env, d.name)}`;
    else { const c = capture(() => { const v = expr(d.e, env); emit(`${mangle(d.name)}=${v};`); }); text = `{${c.join('')}}`; }
    return { d, text, refs };
  };

  const defs = new Map();
  for (const d of decls) if (d.k === 'def') defs.set(d.name, gen(d));
  const out = [], vals = [];
  for (const g of defs.values()) if (g.d.ps.length) out.push(g.text); else vals.push(g.d.name);
  if (vals.length) out.push(`let ${vals.map(mangle).join(',')};`);
  // values in dependency order, looking through functions
  const done = new Set();
  const visit = (n) => { if (done.has(n)) return; done.add(n); const g = defs.get(n); if (!g) return; for (const r of g.refs) visit(r); if (!g.d.ps.length) out.push(g.text); };
  for (const n of vals) visit(n);
  return { code: out.join('\n'), names: [...defs.keys()], functions: [...defs.values()].filter((g) => g.d.ps.length).length };
}
