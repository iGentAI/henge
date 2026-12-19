// Bluestone: the machine.
//
// This file is the whole of what Henge asks of its host, apart from a screen and an
// event queue (see door.js). It contains
//   1. an interpreter for the one-page instruction set, which is the definition, and
//   2. a translator from Bluestone code to WebAssembly, which is only an accelerator:
//      both must agree on every register and every word of memory, instruction by
//      instruction (test/machine.test.mjs checks exactly that).
//
// Memory layout of the WebAssembly memory (bytes):
//   0..63       registers r0..r15
//   64..71      on leaving translated code: pc, and whether the machine halted
//   65536..     for each code address, the table slot of its translation, or 0
//   0x410000..  the machine's 2^24 words
'use strict';

export const OP = {
  ADD: 0, SUB: 1, MUL: 2, MULH: 3, DIV: 4, REM: 5, AND: 6, OR: 7, XOR: 8, SHL: 9, SHR: 10, SAR: 11,
  EQ: 12, LT: 13, LTU: 14, LD: 15, ST: 16, JR: 17, JAL: 18, BZ: 19, BNZ: 20, LUI: 21, HALT: 22, MARK: 31,
};
export const OPNAME = [];
for (const k in OP) OPNAME[OP[k]] = k;

export const WORDS = 1 << 24;
const ADDR = WORDS - 1;
const TABLE = 1 << 20;                 // code lives in the first 2^20 words
const SLOTMAP = 65536;
const BASE = SLOTMAP + TABLE * 4;
const PAGES = (BASE + WORDS * 4) / 65536;
const SLOTS = 1 << 17;                 // translated regions at most; starts over when exceeded
const FIRST_SLOTS = 1 << 12;           // room for so many at first, then twice as many: browsers pay for every slot in every module
const HOT = 24;                        // transfers to an address before it is translated
const REGION_LIMIT = 3000;             // instructions in one translated region
const SLACK = REGION_LIMIT * 2;        // how far translated code may overrun its fuel
const BATCH = 64;                      // regions worth translating together...
const PATIENCE = 1500000;              // ...or after interpreting this many instructions

export const enc1 = (op, rd, ra, rb, imm) => ((op << 27) | (rd << 23) | (ra << 19) | (rb << 15) | (imm & 0x7fff)) | 0;
export const enc2 = (op, rd, off) => ((op << 27) | (rd << 23) | (off & 0x7fffff)) | 0;

export function disasm(w, pc = null) {
  const op = w >>> 27, rd = (w >>> 23) & 15, ra = (w >>> 19) & 15, rb = (w >>> 15) & 15, imm = (w << 17) >> 17, off = (w << 9) >> 9;
  const n = OPNAME[op] || '???';
  if (op === OP.HALT) return n;
  if (op >= 18) return `${n} r${rd}, ${op === OP.LUI ? '0x' + ((off << 9) >>> 0).toString(16) : pc === null ? off : pc + 1 + off}`;
  return `${n} r${rd}, r${ra}, r${rb}${imm ? (imm > 0 ? ' + ' : ' - ') + Math.abs(imm) : ''}`;
}

// Does this browser know calls that leave nothing behind? (A module with one such call.) If not,
// each region goes back to a loop that calls the next one: slower, but the same.
const TAIL_CALLS = WebAssembly.validate(new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, 1, 4, 1, 0x60, 0, 0, 3, 2, 1, 0, 10, 6, 1, 4, 0, 0x12, 0, 0x0b]));

export class Machine {
  constructor(options = {}) {
    this.useJit = options.jit !== false;
    this.tail = options.tail ?? TAIL_CALLS;
    this.memory = new WebAssembly.Memory({ initial: PAGES, maximum: PAGES });
    this.reset();
    this.onTranslate = options.onTranslate || null;
  }

  reset() {
    this.R = new Int32Array(this.memory.buffer, 0, 32);
    this.M = new Int32Array(this.memory.buffer, BASE, WORDS);
    this.bytes = new Uint8Array(this.memory.buffer, BASE, WORDS * 4);
    this.R.fill(0);
    this.pc = 0;
    this.icount = 0;                   // instructions executed since birth: the machine's clock
    this.halted = false;
    this.flush();
  }

  // Forget all translations (used when code was replaced wholesale).
  flush() {
    this.table = new WebAssembly.Table({ element: 'anyfunc', initial: FIRST_SLOTS, maximum: SLOTS });
    this.has = new Int32Array(this.memory.buffer, SLOTMAP, TABLE);
    this.has.fill(0);
    this.nextSlot = 1;
    this.since = 0;
    this.heat = new Uint8Array(TABLE);
    this.queue = [];
    this.stats = { regions: 0, modules: 0, instrs: 0, ms: 0 };
    this.enter = null;
  }

  // Code words in [lo, hi) changed: translations that could contain them are dropped.
  // Regions never span a MARK, and the compiler only ever patches a function's first
  // word, so invalidating every entry inside the range is exact. A translated function
  // checks on entry that the slot map still names it, so clearing the map is enough even
  // for callers that reach it directly.
  invalidate(lo, hi) {
    for (let a = lo; a < hi; a++) if (this.has[a]) { this.table.set(this.has[a], null); this.has[a] = 0; this.heat[a] = 0; }
  }

  // Run until the machine halts or `limit` instructions have been executed.
  // With exact=true it stops after exactly `limit` instructions (or at a halt).
  run(limit, exact = false) {
    let left = limit;
    this.halted = false;
    while (left > 0 && !this.halted) {
      if (this.useJit && this.pc >>> 0 < TABLE && this.has[this.pc] && (!exact || left > SLACK)) {
        const give = Math.min(left, 0x3fffffff) - (exact ? SLACK : 0);
        const rest = this.enter(this.pc, give);
        this.pc = this.R[16];
        left -= give - rest; this.icount += give - rest;
        if (this.R[17]) { this.R[17] = 0; this.halted = true; }
        continue;
      }
      const chunk = this.useJit ? Math.min(left, 100000) : Math.min(left, 0x3fffffff);
      const used = this.interpret(chunk);
      left -= used; this.icount += used; this.since += used;
      if (this.queue.length >= BATCH || (this.queue.length && this.since > PATIENCE)) { this.translateQueue(); this.since = 0; }
    }
    return limit - left;
  }

  // The definition of the machine. Returns the number of instructions executed.
  interpret(limit) {
    const R = this.R, M = this.M, has = this.has, heat = this.heat, jit = this.useJit;
    let pc = this.pc, n = 0;
    while (n < limit) {
      const w = M[pc & ADDR], op = w >>> 27, rd = (w >>> 23) & 15;
      n++;
      if (op < 18) {
        const a = R[(w >>> 19) & 15], b = (R[(w >>> 15) & 15] + ((w << 17) >> 17)) | 0;
        let v;
        switch (op) {
          case 0: v = a + b; break;
          case 1: v = a - b; break;
          case 2: v = Math.imul(a, b); break;
          case 3: v = Number((BigInt(a) * BigInt(b)) >> 32n); break;
          case 4: v = b === 0 ? -1 : ((a >>> 0) / (b >>> 0)) >>> 0; break;
          case 5: v = b === 0 ? a : (a >>> 0) % (b >>> 0); break;
          case 6: v = a & b; break;
          case 7: v = a | b; break;
          case 8: v = a ^ b; break;
          case 9: v = a << b; break;
          case 10: v = a >>> b; break;
          case 11: v = a >> b; break;
          case 12: v = a === b ? 1 : 0; break;
          case 13: v = a < b ? 1 : 0; break;
          case 14: v = (a >>> 0) < (b >>> 0) ? 1 : 0; break;
          case 15: v = M[(a + b) & ADDR]; break;
          case 16: M[(a + b) & ADDR] = R[rd]; pc = (pc + 1) | 0; continue;
          default: {                                                       // JR
            const next = (a + b) | 0;
            if (rd) R[rd] = (pc + 1) | 0;
            pc = next;
            if (jit && pc >>> 0 < TABLE) { if (has[pc]) break; if (heat[pc] < HOT && ++heat[pc] === HOT) this.queue.push(pc); }
            continue;
          }
        }
        if (op === 17) break;
        if (rd) R[rd] = v;
        pc = (pc + 1) | 0;
      } else {
        const off = (w << 9) >> 9;
        if (op === 18) {
          if (rd) R[rd] = (pc + 1) | 0;
          pc = (pc + 1 + off) | 0;
          if (jit && (rd || off < 0) && pc >>> 0 < TABLE) { if (has[pc]) break; if (heat[pc] < HOT && ++heat[pc] === HOT) this.queue.push(pc); }
        } else if (op === 19 || op === 20) {
          if ((R[rd] === 0) === (op === 19)) {
            pc = (pc + 1 + off) | 0;
            if (jit && off < 0 && pc >>> 0 < TABLE) { if (has[pc]) break; if (heat[pc] < HOT && ++heat[pc] === HOT) this.queue.push(pc); }
          } else pc = (pc + 1) | 0;
        } else if (op === 21) {
          if (rd) R[rd] = off << 9;
          pc = (pc + 1) | 0;
        } else {                                                           // HALT, and anything undefined
          pc = (pc + 1) | 0; this.halted = true; break;
        }
      }
    }
    this.pc = pc;
    return n;
  }

  // Translate a list of addresses now (used at boot with a list recorded at build time).
  warm(list) { for (const pc of list) if (!this.has[pc]) this.queue.push(pc); this.translateQueue(); }

  translateQueue() {
    const t0 = performance.now();
    const seen = new Set(), regions = [];
    while (this.queue.length) {
      const pc = this.queue.pop();
      if (seen.has(pc) || pc >>> 0 >= TABLE || this.has[pc]) continue;
      seen.add(pc);
      const r = buildRegion(this.M, pc);
      if (r) { regions.push(r); this.stats.instrs += r.size; }
    }
    if (!regions.length) return;
    if (this.nextSlot + regions.length >= SLOTS) { this.flush(); return; }
    while (this.nextSlot + regions.length >= this.table.length) this.table.grow(this.table.length);
    for (const r of regions) r.slot = this.nextSlot++;
    const bin = emitModule(regions, this.stats.modules === 0 || !this.enter, this.tail);
    const mod = new WebAssembly.Module(bin);
    const inst = new WebAssembly.Instance(mod, { h: { m: this.memory, t: this.table } });
    if (inst.exports.enter) this.enter = inst.exports.enter;
    for (const r of regions) this.has[r.pc] = r.slot;
    this.stats.modules++; this.stats.regions += regions.length; this.stats.ms += performance.now() - t0;
    if (this.onTranslate) this.onTranslate(this.stats);
  }
}

// ---------------------------------------------------------------- regions
//
// A region is everything reachable from an entry address without a call, a return, or
// a jump to another function (a target preceded by MARK).

function buildRegion(M, entry) {
  const starts = new Set([entry]), work = [entry], seen = new Set();
  const isFunction = (t) => (M[(t - 1) & ADDR] >>> 27) === OP.MARK;
  let size = 0;
  while (work.length) {                                   // find leaders
    let pc = work.pop();
    while (!seen.has(pc)) {
      if (size++ > REGION_LIMIT) return null;
      seen.add(pc);
      const w = M[pc & ADDR], op = w >>> 27;
      if (op === OP.JR || op >= 21 && op !== OP.LUI) break;
      if (op === OP.JAL) {
        if ((w >>> 23) & 15) break;
        const t = pc + 1 + ((w << 9) >> 9);
        if (!isFunction(t) && !starts.has(t)) { starts.add(t); work.push(t); } else if (!isFunction(t)) starts.add(t);
        break;
      }
      if (op === OP.BZ || op === OP.BNZ) {
        const t = pc + 1 + ((w << 9) >> 9);
        if (!starts.has(t)) { starts.add(t); work.push(t); }
        if (!starts.has(pc + 1)) { starts.add(pc + 1); work.push(pc + 1); }
        break;
      }
      pc++;
    }
  }
  const blocks = new Map();
  for (const s of starts) {
    const b = { pc: s, code: [], succ: [], preds: [], term: null, target: 0, other: 0, reg: 0 };
    let pc = s;
    for (;;) {
      const w = M[pc & ADDR], op = w >>> 27, rd = (w >>> 23) & 15, off = (w << 9) >> 9;
      if (op === OP.JR) { b.term = 'jr'; b.code.push(w); b.at = pc; break; }
      if (op === OP.JAL) {
        b.at = pc;
        const to = pc + 1 + off; b.target = to;
        if (rd || isFunction(to)) { b.term = 'call'; b.reg = rd; } else { b.term = 'jump'; b.succ = [to]; }
        b.extra = 1; break;
      }
      if (op === OP.BZ || op === OP.BNZ) { b.term = op === OP.BZ ? 'bz' : 'bnz'; b.reg = rd; b.target = pc + 1 + off; b.other = pc + 1; b.succ = [b.target, pc + 1]; b.extra = 1; break; }
      if (op === OP.HALT || op > 21) { b.term = 'halt'; b.at = pc; b.extra = 1; break; }
      b.code.push(w); pc++;
      if (starts.has(pc)) { b.term = 'fall'; b.target = pc; b.succ = [pc]; b.extra = 0; break; }
    }
    b.cost = b.code.length + (b.extra || 0);
    blocks.set(s, b);
  }
  // reverse postorder
  const order = [], mark = new Set(), stack = [[blocks.get(entry), 0]]; mark.add(entry);
  while (stack.length) {
    const top = stack[stack.length - 1], b = top[0];
    if (top[1] < b.succ.length) { const s = b.succ[top[1]++]; if (!mark.has(s)) { mark.add(s); stack.push([blocks.get(s), 0]); } } else { order.push(b); stack.pop(); }
  }
  order.reverse();
  order.forEach((b, i) => { b.rpo = i; b.header = false; b.forward = 0; b.kids = []; });
  for (const b of order) for (const s of b.succ) blocks.get(s).preds.push(b);
  // dominators (Cooper, Harvey, Kennedy)
  order[0].idom = order[0];
  for (let changed = true; changed;) {
    changed = false;
    for (let i = 1; i < order.length; i++) {
      let d = null;
      for (let p of order[i].preds) {
        if (!p.idom) continue;
        if (!d) { d = p; continue; }
        let q = d; while (p !== q) { while (p.rpo > q.rpo) p = p.idom; while (q.rpo > p.rpo) q = q.idom; }
        d = p;
      }
      if (order[i].idom !== d) { order[i].idom = d; changed = true; }
    }
  }
  const dominates = (a, b) => { while (b.rpo > a.rpo) b = b.idom; return a === b; };
  for (const b of order) for (const s of new Set(b.succ)) {
    const t = blocks.get(s);
    if (t.rpo <= b.rpo) { if (!dominates(t, b)) return null; t.header = true; } else t.forward++;
  }
  for (const b of order) if (b.succ.length === 2 && b.succ[0] === b.succ[1]) { const t = blocks.get(b.succ[0]); if (t.rpo > b.rpo) t.forward++; }
  for (let i = 1; i < order.length; i++) order[i].idom.kids.push(order[i]);
  for (const b of order) b.kids.sort((x, y) => y.rpo - x.rpo);
  flow(order, blocks);
  let n = 0; for (const b of order) n += b.cost;
  return { pc: entry, order, blocks, size: n, isEntry: isFunction(entry) };
}

function uses(w) {                                        // bit masks of registers read and written by a form-1 or LUI word
  const op = w >>> 27, rd = 1 << ((w >>> 23) & 15);
  if (op === OP.LUI) return [0, rd & ~1];
  let u = (1 << ((w >>> 19) & 15)) | (1 << ((w >>> 15) & 15));
  if (op === OP.ST) return [(u | rd) & ~1, 0];
  return [u & ~1, rd & ~1];
}

function flow(order, blocks) {
  for (const b of order) {
    let use = 0, def = 0;
    for (const w of b.code) { const [u, d] = uses(w); use |= u & ~def; def |= d; }
    if (b.term === 'bz' || b.term === 'bnz') use |= (1 << b.reg) & ~def & ~1;
    if (b.term === 'call') def |= (1 << b.reg) & ~1;
    b.use = use; b.def = def; b.live = use; b.may = def; b.must = def; b.mustIn = -1;
  }
  for (let changed = true; changed;) {
    changed = false;
    for (let i = order.length - 1; i >= 0; i--) {
      const b = order[i]; let l = b.use;
      for (const s of b.succ) l |= blocks.get(s).live & ~b.def;
      if (l !== b.live) { b.live = l; changed = true; }
    }
  }
  for (const b of order) b.must = b === order[0] ? b.def : -1;
  for (let changed = true; changed;) {
    changed = false;
    for (const b of order) {
      let may = 0, must = b === order[0] ? 0 : -1;
      for (const p of b.preds) { may |= p.may; must &= p.must; }
      may |= b.def; must |= b.def;
      if (may !== b.may || must !== b.must) { b.may = may; b.must = must; changed = true; }
    }
  }
  // A register may be stored on leaving only if it is known there: load it first if some path does not define it.
  let need = order[0].live;
  for (const b of order) {
    if (b.header) { let may = 0, must = b === order[0] ? 0 : -1; for (const p of b.preds) { may |= p.may; must &= p.must; } b.mayIn = may; need |= may & ~must; }
    if (!b.succ.length) need |= b.may & ~b.must;
  }
  order[0].load = need & ~1;
}

// ---------------------------------------------------------------- emission

class Bytes {
  constructor() { this.b = new Uint8Array(1024); this.n = 0; }
  u8(v) { if (this.n === this.b.length) { const c = new Uint8Array(this.n * 2); c.set(this.b); this.b = c; } this.b[this.n++] = v; }
  op(...v) { for (const x of v) this.u8(x); }
  leb(v) { do { let c = v & 127; v >>>= 7; if (v) c |= 128; this.u8(c); } while (v); }
  sleb(v) { v |= 0; for (;;) { const c = v & 127; v >>= 7; if ((v === 0 && !(c & 64)) || (v === -1 && (c & 64))) { this.u8(c); return; } this.u8(c | 128); } }
  raw(o) { for (let i = 0; i < o.n; i++) this.u8(o.b[i]); }
  section(id, body) { this.u8(id); this.leb(body.n); this.raw(body); }
  done() { return this.b.subarray(0, this.n); }
}

const I32 = 0x7f, VOID = 0x40;
const FUEL = 0;                                           // local 0 is fuel; local i is register i (i >= 1)
const TARGET = 16, SLOT = 17;
const LOOP = 0x03, BLOCK = 0x02, IF = 0x04, ELSE = 0x05, END = 0x0b, BR = 0x0c, BR_IF = 0x0d;

function emitModule(regions, withEnter, tail) {
  const m = new Bytes(); m.op(0, 0x61, 0x73, 0x6d, 1, 0, 0, 0);
  const types = new Bytes(); types.leb(2);
  types.op(0x60, 1, I32, 1, I32);                         // region : fuel -> fuel left
  types.op(0x60, 2, I32, I32, 1, I32);                    // enter  : pc, fuel -> fuel left
  m.section(1, types);
  const imp = new Bytes(); imp.leb(2);
  imp.op(1, 0x68, 1, 0x6d, 2, 1); imp.leb(PAGES); imp.leb(PAGES);
  imp.op(1, 0x68, 1, 0x74, 1, 0x70, 1); imp.leb(FIRST_SLOTS); imp.leb(SLOTS);
  m.section(2, imp);
  const count = regions.length + (withEnter ? 1 : 0);
  const fn = new Bytes(); fn.leb(count); for (let i = 0; i < regions.length; i++) fn.u8(0); if (withEnter) fn.u8(1);
  m.section(3, fn);
  if (withEnter) { const ex = new Bytes(); ex.leb(1); ex.leb(5); for (const c of 'enter') ex.u8(c.charCodeAt(0)); ex.u8(0); ex.leb(regions.length); m.section(7, ex); }
  const el = new Bytes(); el.leb(1);                      // regions take consecutive slots
  el.u8(0); el.u8(0x41); el.sleb(regions[0].slot); el.u8(END); el.leb(regions.length); regions.forEach((r, i) => el.leb(i));
  m.section(9, el);
  const code = new Bytes(); code.leb(count);
  const here = new Map(regions.map((r, i) => [r.pc, i]));
  for (const r of regions) { const f = emitRegion(r, here, tail); code.leb(f.n); code.raw(f); }
  if (withEnter) {                                        // enter(pc, fuel) = table[slotmap[pc]](fuel)
    const f = new Bytes();
    if (tail) { f.leb(0); f.op(0x20, 1, 0x20, 0, 0x41, 2, 0x74, 0x28, 2); f.leb(SLOTMAP); f.op(0x11, 0, 0, END); }
    else {                                                // again and again, until there is no fuel, or no translation, or the machine halts
      const leaveIf = () => f.op(IF, VOID, 0x20, 1, 0x0f, END);
      f.leb(1); f.leb(1); f.u8(I32); f.op(LOOP, VOID);
      f.op(0x20, 0, 0x41, 2, 0x74, 0x28, 2); f.leb(SLOTMAP); f.op(0x22, 2, 0x45); leaveIf();
      f.op(0x20, 1, 0x20, 2, 0x11, 0, 0, 0x22, 1, 0x41, 0, 0x4c); leaveIf();
      f.op(0x41, 0, 0x28, 2); f.leb(68); leaveIf();
      f.op(0x41, 0, 0x28, 2); f.leb(64); f.op(0x22, 0, 0x41); f.sleb(TABLE); f.u8(0x4f); leaveIf();
      f.op(BR, 0, END, 0x00, END);
    }
    code.leb(f.n); code.raw(f);
  }
  m.section(10, code);
  return m.done();
}

function emitRegion(region, here, tail) {
  const o = new Bytes(), { blocks, order } = region;
  o.leb(1); o.leb(17); o.u8(I32);                          // locals 1..15 are registers, then TARGET and SLOT
  const get = (r) => { if (r) { o.u8(0x20); o.leb(r); } else o.op(0x41, 0); };
  const set = (r) => { if (r) { o.u8(0x21); o.leb(r); } else o.u8(0x1a); };
  const konst = (v) => { o.u8(0x41); o.sleb(v); };
  const storeRegs = (mask) => { for (let r = 1; r < 16; r++) if (mask & (1 << r)) { o.op(0x41, 0, 0x20, r, 0x36, 2); o.leb(r * 4); } };
  const storePcK = (pc) => { o.op(0x41, 0); konst(pc | 0); o.op(0x36, 2); o.leb(64); };
  const exit = () => o.op(0x20, FUEL, 0x0f);              // return fuel
  const operandB = (w) => {
    const rb = (w >>> 15) & 15, imm = (w << 17) >> 17;
    if (!rb) konst(imm); else { get(rb); if (imm) { konst(imm); o.u8(0x6a); } }
  };
  const address = (w) => { const ra = (w >>> 19) & 15, rb = (w >>> 15) & 15, imm = (w << 17) >> 17; if (!ra) operandB(w); else { get(ra); if (rb || imm) { operandB(w); o.u8(0x6a); } } o.op(0x41, 2, 0x74); konst((ADDR << 2) | 0); o.u8(0x71); };

  const body = (b) => {
    for (const w of b.code) {
      const op = w >>> 27, rd = (w >>> 23) & 15, ra = (w >>> 19) & 15;
      if (op === OP.JR) break;
      if (op === OP.LUI) { if (rd) { konst(((w << 9) >> 9) << 9); set(rd); } continue; }
      if (op === OP.ST) { address(w); get(rd); o.op(0x36, 2); o.leb(BASE); continue; }
      if (!rd) continue;
      if (op === OP.LD) { address(w); o.op(0x28, 2); o.leb(BASE); set(rd); continue; }
      if (op === OP.ADD && !((w >>> 15) & 15) && !((w << 17) >> 17)) { get(ra); set(rd); continue; }
      if (op === OP.ADD && !ra) { operandB(w); set(rd); continue; }
      if (op === OP.MULH) { get(ra); o.u8(0xac); operandB(w); o.op(0xac, 0x7e, 0x42, 32, 0x87, 0xa7); set(rd); continue; }
      if (op === OP.DIV || op === OP.REM) {
        const constant = !((w >>> 15) & 15) && ((w << 17) >> 17);
        if (constant) { get(ra); operandB(w); o.u8(op === OP.DIV ? 0x6e : 0x70); } else {
          operandB(w); o.op(0x04, I32); get(ra); operandB(w); o.u8(op === OP.DIV ? 0x6e : 0x70); o.u8(ELSE); if (op === OP.DIV) konst(-1); else get(ra); o.u8(END);
        }
        set(rd); continue;
      }
      get(ra); operandB(w);
      o.u8([0x6a, 0x6b, 0x6c, 0, 0, 0, 0x71, 0x72, 0x73, 0x74, 0x76, 0x75, 0x46, 0x48, 0x49][op]);
      set(rd);
    }
  };
  const spend = (n) => { if (n) { o.op(0x20, FUEL); konst(n); o.op(0x6b, 0x21, FUEL); } };

  // Structured control flow from the dominator tree (after Ramsey, "Beyond Relooper").
  const scope = [];                                        // innermost last: {pc, kind}
  const depthOf = (pc) => { for (let i = scope.length - 1, d = 0; i >= 0; i--, d++) if (scope[i].pc === pc) return d; throw new Error('no scope'); };
  const go = (from, pc) => { const t = blocks.get(pc); if (t.rpo <= from.rpo || t.forward > 1) { o.u8(BR); o.leb(depthOf(pc)); } else tree(t); };
  const tree = (b) => {
    if (b.header) {
      o.op(LOOP, VOID); scope.push({ pc: b.pc });
      o.op(0x20, FUEL, 0x41, 0, 0x4c, IF, VOID); storeRegs(b.mayIn); storePcK(b.pc); exit(); o.u8(END);
    }
    const merges = b.kids.filter((k) => k.forward > 1);
    within(b, merges, 0);
    if (b.header) { o.op(0x00, END); scope.pop(); }       // the loop body never falls through
  };
  const within = (b, merges, i) => {
    if (i < merges.length) {
      o.op(BLOCK, VOID); scope.push({ pc: merges[i].pc });
      within(b, merges, i + 1);
      o.u8(END); scope.pop();
      tree(merges[i]);
      return;
    }
    body(b); spend(b.cost);
    switch (b.term) {
      case 'fall': case 'jump': go(b, b.target); break;
      case 'bz': case 'bnz':
        get(b.reg); if (b.term === 'bz') o.u8(0x45);
        o.op(IF, VOID); scope.push({ pc: -1 });
        go(b, b.target);
        o.u8(ELSE);
        go(b, b.other);
        o.u8(END); scope.pop();
        o.u8(0x00);
        break;
      case 'call':
        if (b.reg) { konst(b.at + 1); set(b.reg); }
        storeRegs(b.may);
        transfer(b.target | 0);
        break;
      case 'jr': {
        // the target is computed before the link register is overwritten
        const w = b.code[b.code.length - 1], rd = (w >>> 23) & 15, ra = (w >>> 19) & 15;
        if (ra) { get(ra); operandB(w); o.u8(0x6a); } else operandB(w);
        o.op(0x21, TARGET);
        if (rd) { konst(b.at + 1); set(rd); }
        storeRegs(b.may);
        hop();
        break;
      }
      default:                                             // halt
        storeRegs(b.may); storePcK(b.at + 1); o.op(0x41, 0, 0x41, 1, 0x36, 2); o.leb(68); exit();
    }
  };
  const leaveIf = (target) => { o.op(IF, VOID, 0x41, 0); target(); o.op(0x36, 2); o.leb(64); exit(); o.u8(END); };
  const jumpToSlot = () => { o.op(0x20, FUEL, 0x20, SLOT, 0x13, 0, 0); };   // return_call_indirect
  // Go to the region at a known address if it is translated, otherwise leave.
  const transfer = (pc) => {
    if (!tail) { storePcK(pc); exit(); o.u8(0x00); return; }
    if (here.has(pc)) { o.op(0x20, FUEL, 0x12); o.leb(here.get(pc)); return; }   // return_call
    if (pc >>> 0 >= TABLE) { storePcK(pc); exit(); o.u8(0x00); return; }
    o.op(0x41, 0, 0x28, 2); o.leb(SLOTMAP + pc * 4); o.op(0x22, SLOT, 0x45);
    leaveIf(() => konst(pc)); jumpToSlot();
  };
  // The same for an address in TARGET.
  const hop = () => {
    if (!tail) { o.op(0x41, 0, 0x20, TARGET, 0x36, 2); o.leb(64); exit(); o.u8(0x00); return; }
    o.op(0x20, TARGET); konst(TABLE); o.u8(0x4f); leaveIf(() => o.op(0x20, TARGET));
    o.op(0x20, TARGET, 0x41, 2, 0x74, 0x28, 2); o.leb(SLOTMAP); o.op(0x22, SLOT, 0x45);
    leaveIf(() => o.op(0x20, TARGET)); jumpToSlot();
  };

  if (region.isEntry && tail) {                            // has this function been replaced?
    o.op(0x41, 0, 0x28, 2); o.leb(SLOTMAP + region.pc * 4); o.op(0x22, SLOT); konst(region.slot); o.op(0x47, IF, VOID);
    o.op(0x20, SLOT, 0x45); leaveIf(() => konst(region.pc)); jumpToSlot(); o.u8(END);
  }
  // region entry: out of fuel?
  if (!order[0].header) { o.op(0x20, FUEL, 0x41, 0, 0x4c, IF, VOID); storePcK(region.pc); exit(); o.u8(END); }
  for (let r = 1; r < 16; r++) if (order[0].load & (1 << r)) { o.op(0x41, 0, 0x28, 2); o.leb(r * 4); set(r); }
  tree(order[0]);
  o.op(0x00, END);
  return o;
}
