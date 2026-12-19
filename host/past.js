// The past.
//
// Between halts the machine is deterministic, and at a halt it is touched only through
// `write`. So what was written, and when, is its whole history: from a copy of any earlier
// moment, every later one can be lived again exactly. This file keeps that history, lives
// moments again in a second machine, and records single frames instruction by instruction, so
// that the machine can ask what caused what. What the answers mean is the machine's business
// (src/27-why.sn).
//
// A *moment* is a halt at which the machine asked for a frame; moments are numbered from 0.
'use strict';
import { Machine, OP } from './machine.js';
import { textWords, readText, VOICE } from './door.js';

const LEAF = 1024, LAST_WORD = (1 << 24) - 1;           // a page of memory; the bits of an address
const KEPT_PAGES = 0xD80000 / LEAF;                       // beyond are scratch space and the picture
const MARK_EVERY = 2.4e9;                                 // instructions between marks; a quarter of it when nothing moves and nobody waits
const LONGEST = 1 << 26;                                  // instructions recorded of one frame at most: if it has more, the last of them
const PATIENT = 4e9;                                      // instructions lived again to find one cause
const ENDLESS = 6e9;                                      // instructions after which a supposed frame is given up
const TWO31 = 2147483648;

export class Past {
  // `packed` is the image the machine was started from (see image.js), `most` how many marks to keep
  constructor(m, packed, most = 10) {
    this.m = m; this.most = most; this.markEvery = MARK_EVERY; this.longest = LONGEST;
    this.packed = new Int32Array(packed.buffer, packed.byteOffset, packed.byteLength >> 2);
    this.where = new Int32Array(1 << 14).fill(-1);        // where each page of the image is in it
    for (let k = 0; k < this.packed[0]; k++) this.where[this.packed[1 + k * (LEAF + 1)]] = 2 + k * (LEAF + 1);
    this.tape = new Int32Array(1 << 16); this.end = 0;    // records: instruction number (2 words), address, length, words
    // moments: instruction number, place on the tape, and which code there was
    this.at = new Float64Array(1 << 12); this.from = new Float64Array(1 << 12); this.code = new Float64Array(1 << 12); this.count = 0;
    this.version = 0;                                     // the code there is now: a number that never stands for any other code
    this.changes = [];                                    // and after which moments: the latest last
    this.marks = [];
    this.p = null; this.j = -1;                           // the second machine, and the moment it is at
    this.painted = -1;                                    // the moment whose picture it holds
    this.n = 0; this.frame = -1;                          // the recorded frame
  }

  // ---------------------------------------------------------------- keeping history

  // The world writes into the machine. There is no other way.
  write(a, words) {
    const n = words.length, c = this.m.icount;
    if (this.end + n + 4 > this.tape.length) { const t = new Int32Array(Math.max(this.tape.length * 2, this.end + n + 4)); t.set(this.tape); this.tape = t; }
    const t = this.tape; let e = this.end;
    t[e++] = c % TWO31; t[e++] = Math.floor(c / TWO31); t[e++] = a; t[e++] = n;
    for (let i = 0; i < n; i++) { t[e++] = words[i]; this.m.M[(a + i) & LAST_WORD] = words[i]; }
    this.end = e;
  }

  // Called when the machine has asked for a frame, before it is answered.
  moment() {
    const k = this.count, m = this.m;
    if (k === this.at.length) for (const f of ['at', 'from', 'code']) { const t = new Float64Array(k * 2); t.set(this[f]); this[f] = t; }
    this.at[k] = m.icount; this.from[k] = this.end; this.code[k] = this.version; this.count = k + 1;
    if (!this.marks.length || this.markNext || m.icount - this.marks[this.marks.length - 1].at > (m.M[64] === 2 ? this.markEvery / 4 : this.markEvery)) { this.markNext = false; this.mark(k); }
    if (this.armed) { this.armed = false; this.copyPresent(k); this.pending = k; }
  }

  codeReplaced(a, b) { this.m.invalidate(a, b); this.version++; const k = this.count - 1, l = this.changes; if (k >= 0 && l[l.length - 1] !== k) l.push(k); }

  // Keep the pages that differ from the image.
  mark(k) {
    const M = this.m.M, B = this.packed, out = [];
    for (let p = 0; p < KEPT_PAGES; p++) {
      const o = p * LEAF, w = this.where[p]; let i = 0;
      if (w < 0) while (i < LEAF && M[o + i] === 0) i++; else while (i < LEAF && M[o + i] === B[w + i]) i++;
      if (i < LEAF) out.push(p);
    }
    const pages = new Int32Array(out.length * LEAF), index = new Map();
    out.forEach((p, i) => { pages.set(M.subarray(p * LEAF, (p + 1) * LEAF), i * LEAF); index.set(p, i); });
    this.marks.push({ k, at: this.m.icount, R: this.m.R.slice(0, 16), pc: this.m.pc, version: this.version, pages, index });
    // too many: drop the one that is missed least, so that marks grow sparser with age
    while (this.marks.length > this.most) {
      let best = 1, least = Infinity; const now = this.m.icount;
      for (let i = 1; i < this.marks.length - 1; i++) { const gap = (this.marks[i + 1].at - this.marks[i - 1].at) / (now - this.marks[i - 1].at); if (gap < least) { least = gap; best = i; } }
      this.marks.splice(best, 1);
    }
  }

  valueIn(mark, a) {
    const p = a >> 10, i = a & (LEAF - 1), k = mark.index.get(p);
    return k !== undefined ? mark.pages[k * LEAF + i] : this.where[p] < 0 ? 0 : this.packed[this.where[p] + i];
  }

  // ---------------------------------------------------------------- living it again

  second() { if (!this.p) { this.p = new Machine(); this.pVersion = -1; } return this.p; }

  settle(R, pc, icount, version, k) {
    const p = this.p; p.R.set(R.subarray ? R.subarray(0, 16) : R); p.pc = pc; p.icount = icount; p.halted = true; this.j = k; this.painted = -1;
    if (version !== this.pVersion) { p.flush(); this.pVersion = version; }
  }

  copyPresent(k) { this.second().M.set(this.m.M); this.settle(this.m.R, this.m.pc, this.m.icount, this.version, k); this.painted = k; }

  restore(mark) {
    const p = this.second(), M = p.M, B = this.packed;
    for (let q = 0; q < KEPT_PAGES; q++) {
      const o = q * LEAF, i = mark.index.get(q);
      if (i !== undefined) M.set(mark.pages.subarray(i * LEAF, (i + 1) * LEAF), o);
      else if (this.where[q] >= 0) M.set(B.subarray(this.where[q], this.where[q] + LEAF), o); else M.fill(0, o, o + LEAF);
    }
    this.settle(mark.R, mark.pc, mark.at, mark.version, mark.k);
    if (!p.has.some((x) => x)) this.afresh();
  }

  // Forget what the second machine has translated, and begin with what the first one has found worth it, as far
  // as that is there already. (Where there is no code yet there are zeros.)
  afresh() { const p = this.p; p.flush(); p.warm(this.warmList().filter((a) => p.M[a] !== 0)); }

  warmList() { const out = [], has = this.m.has; for (let a = 0; a < has.length; a++) if (has[a]) out.push(a); return out; }

  // Write what the world wrote at this halt.
  retell(p) {
    const t = this.tape; let e = this.reading;
    while (e < this.end && t[e + 1] * TWO31 + t[e] === p.icount) { const a = t[e + 2], n = t[e + 3]; for (let i = 0; i < n; i++) p.M[(a + i) & LAST_WORD] = t[e + 4 + i]; e += 4 + n; }
    this.reading = e;
  }

  // Live from one moment to the next. Of a frame that is too long only the last part is recorded: there
  // nearly all is painted that one sees.
  live(record = false) {
    const p = this.p; let skip = record && this.j + 1 < this.count ? Math.max(0, this.at[this.j + 1] - this.at[this.j] - this.longest) : 0, skipped = skip > 0;
    this.reading = this.from[this.j];
    this.retell(p);
    for (;;) {
      let there = false;                                  // (it may halt in the part that is passed over)
      if (skip > 0) { skip -= p.run(skip, true); there = p.halted; }
      if (!there) {
        if (skipped) { this.begin(this.frame); skipped = false; }
        if (record) this.record(); else p.run(4e11);
      }
      if (!p.halted) throw new Error('the past does not halt');
      const what = p.M[64];
      if (what === 1 || what === 2) break;
      if (what === 3) p.invalidate(p.M[65], p.M[66]);
      this.retell(p);
    }
    this.j++; this.painted = this.j;
    // It has the code now that there was then. (Where a frame leads that is not over yet nobody knows: so nobody
    // may go on from there.)
    if (this.j < this.count) this.pVersion = this.code[this.j]; else this.pVersion = this.j = this.painted = -1;
  }

  // Bring the second machine to moment k.
  seek(k) {
    let mark = this.marks[0];
    for (const m of this.marks) if (m.k <= k) mark = m;
    if (!this.p || this.j > k || this.j < mark.k) this.restore(mark);
    while (this.j < k) this.live();
    if (this.p.icount !== this.at[k]) throw new Error(`the past went differently: moment ${k} at ${this.p.icount}, not ${this.at[k]}`);
  }

  // ---------------------------------------------------------------- recording
  //
  // For each instruction its address and the value it put into a register; for a store, its
  // number among the stores, which have their own list: address, word before, word after.

  begin(k) {
    this.frame = k; this.n = 0; this.s = 0; this.heads = null; this.first = this.p.icount; this.R0 = this.p.R.slice(0, 16);
    if (!this.pcs) { this.pcs = new Int32Array(1 << 22); this.vals = new Int32Array(1 << 22); for (const f of ['sAt', 'sAddr', 'sOld', 'sNew']) this[f] = new Int32Array(1 << 19); }
  }

  // The frame that begins at moment k; or, if that is going on still, the one before: for what the world will
  // answer in it nobody knows yet.
  recordFrame(k) { k = Math.min(k, this.count - 2); if (k < 0) return; this.seek(k); this.begin(k); this.live(true); }

  record() {
    const p = this.p, R = p.R, M = p.M;
    let pc = p.pc, { n, s, pcs, vals, sAt, sAddr, sOld, sNew } = this, n0 = n;
    const larger = (f) => { const t = new Int32Array(this[f].length * 2); t.set(this[f]); return (this[f] = t); };
    for (p.halted = false; !p.halted; n++) {
      if (n === pcs.length) {
        if (n < this.longest) { pcs = larger('pcs'); vals = larger('vals'); }
        else { p.icount += n - n0; this.begin(this.frame); n = n0 = s = 0; }   // (its length was not known beforehand: it is begun anew)
      }
      const w = M[pc & LAST_WORD], op = w >>> 27, rd = (w >>> 23) & 15;
      let v = 0, next = (pc + 1) | 0, keep = rd;
      if (op < 18) {
        const a = R[(w >>> 19) & 15], b = (R[(w >>> 15) & 15] + ((w << 17) >> 17)) | 0;
        switch (op) {
          case 0: v = a + b; break;
          case 1: v = a - b; break;
          case 2: v = Math.imul(a, b); break;
          case 3: v = Number((BigInt(a) * BigInt(b)) >> 32n); break;
          case 4: v = b === 0 ? -1 : (a >>> 0) / (b >>> 0); break;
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
          case 15: v = M[(a + b) & LAST_WORD]; break;
          case 16: {
            if (s === sAt.length) { sAt = larger('sAt'); sAddr = larger('sAddr'); sOld = larger('sOld'); sNew = larger('sNew'); }
            const to = (a + b) & LAST_WORD; sAt[s] = n; sAddr[s] = to; sOld[s] = M[to]; sNew[s] = M[to] = R[rd];
            v = s++; keep = 0; break;
          }
          default: v = next; next = (a + b) | 0;             // JR
        }
      } else {
        const off = (w << 9) >> 9;
        if (op === OP.JAL) { v = next; next = (next + off) | 0; }
        else if (op === OP.BZ || op === OP.BNZ) { keep = 0; if ((R[rd] === 0) === (op === OP.BZ)) next = (next + off) | 0; }
        else if (op === OP.LUI) v = off << 9;
        else { keep = 0; p.halted = true; }
      }
      pcs[n] = pc; vals[n] = v;
      if (keep) R[keep] = v;
      pc = next;
    }
    p.pc = pc; p.icount += n - n0; this.n = n; this.s = s;
  }

  // number of stores before instruction i
  storesBefore(i) { let lo = 0, hi = this.s; while (lo < hi) { const k = (lo + hi) >> 1; if (this.sAt[k] < i) lo = k + 1; else hi = k; } return lo; }

  // the last instruction before i that set register r, or -1
  lastSet(r, i) {
    const M = this.p.M;
    for (let k = Math.min(i, this.n) - 1; k >= 0; k--) { const w = M[this.pcs[k] & LAST_WORD], op = w >>> 27; if (((w >>> 23) & 15) === r && op !== 16 && op !== 19 && op !== 20 && op < 22) return k; }
    return -1;
  }

  // Chains through the stores, newest first, of all that share a hash of their address.
  chain(a) {
    const size = 1 << 18;
    if (!this.heads) {
      const h = this.heads = new Int32Array(size).fill(-1), l = this.links = new Int32Array(this.s);
      for (let k = 0; k < this.s; k++) { const b = (this.sAddr[k] ^ (this.sAddr[k] >> 10)) & (size - 1); l[k] = h[b]; h[b] = k; }
    }
    return this.heads[(a ^ (a >> 10)) & (size - 1)];
  }

  // the last store to address a before instruction i, as its number among the stores, or -1
  lastStore(a, i) { for (let k = this.chain(a); k >= 0; k = this.links[k]) if (this.sAddr[k] === a && this.sAt[k] < i) return k; return -1; }

  // what address a held just before instruction i
  wordAt(a, i) {
    let first = -1;
    for (let k = this.chain(a); k >= 0; k = this.links[k]) if (this.sAddr[k] === a) { if (this.sAt[k] < i) return this.sNew[k]; first = k; }
    return first >= 0 ? this.sOld[first] : this.p.M[a];
  }

  // Find the last frame before the recorded one in which the word at a changed, and record
  // that instead: 1. If there is none, the recorded frame is kept, and the answer is 0: never,
  // every frame was lived again; or 2: not as far as the marks tell. A stretch is judged by
  // its marks alone if the whole page around the word is the same at both its ends, or if
  // living it again would take too long.
  lookBack(a) {
    const until = this.frame; let sure = true, spent = 0, upto = until;
    for (let i = this.marks.length - 1; i >= 0; i--) {
      const mark = this.marks[i], next = this.marks[i + 1];
      if (mark.k >= until) continue;
      if (spent > PATIENT || (next && next.k <= until && this.samePage(mark, next, a >> 10))) sure = false;
      else {
        spent += this.at[upto] - mark.at;
        this.restore(mark);
        let changed = -1, before = this.p.M[a];
        while (this.j < upto) { const k = this.j; this.live(); const now = this.p.M[a]; if (now !== before) changed = k; before = now; }
        if (changed >= 0) { this.recordFrame(changed); return 1; }
      }
      upto = mark.k;
    }
    this.recordFrame(until);
    return sure ? 0 : 2;
  }

  samePage(m1, m2, p) { for (let i = p * LEAF; i < (p + 1) * LEAF; i++) if (this.valueIn(m1, i) !== this.valueIn(m2, i)) return false; return true; }

  // ---------------------------------------------------------------- anatomy
  //
  // Every call in the recorded frame: its first step and the one after its last, how deep it
  // lies, the function, and how many instructions were its own. A function that ends by
  // calling another gives its place to it.

  calls() {
    if (this.tree && this.tree.frame === this.frame && this.tree.steps === this.n) return this.tree;
    const M = this.p.M, { pcs, vals, n } = this; let t = new Int32Array(5 << 17), k = 0, sp = this.R0[14];
    const open = [], sps = [], begins = (a) => (M[(a - 1) & LAST_WORD] >>> 27) === OP.MARK;
    const first = (a) => { while (a > 0x4000 && !begins(a)) a--; return a; };
    const enter = (i, a) => { if (5 * k === t.length) { const b = new Int32Array(t.length * 2); b.set(t); t = b; } t[5 * k] = i; t[5 * k + 2] = open.length; t[5 * k + 3] = a; open.push(k++); sps.push(sp); };
    const leave = (i) => { const o = 5 * open.pop(), long = i - t[o]; sps.pop(); t[o + 1] = i; t[o + 4] += long; if (open.length) t[5 * open[open.length - 1] + 4] -= long; };
    enter(0, first(pcs[0]));
    for (let i = 0; i < n - 1; i++) {
      const w = M[pcs[i] & LAST_WORD], op = w >>> 27, rd = (w >>> 23) & 15;
      if (op === OP.JR || op === OP.JAL) {
        const to = pcs[i + 1];
        if (rd) enter(i + 1, to);
        else if (begins(to)) { leave(i + 1); enter(i + 1, to); }
        else if (op === OP.JR) { leave(i + 1); if (!open.length) enter(i + 1, first(to)); }
      } else if (rd === 14 && op < 16) { sp = vals[i]; while (open.length > 1 && sps[sps.length - 1] < sp) leave(i); }   // calls that were abandoned, or left on the other stack
    }
    while (open.length) leave(n);
    return (this.tree = { frame: this.frame, steps: n, t, k });
  }

  // the calls between steps a and b that are at least so long, as many as there is room for
  callsWithin(a, b, long, room) {
    const { t, k } = this.calls(), out = [];
    for (let i = 0; i < k && out.length < room; i++) { const o = 5 * i; if (t[o] >= b) break; if (t[o + 1] > a && t[o + 1] - t[o] >= long) out.push(t[o], t[o + 1], t[o + 2], t[o + 3]); }
    return out;
  }

  // each function with its own instructions and how often it was called, the busiest first
  ownWork(room) {
    const { t, k } = this.calls(), sum = new Map();
    for (let i = 0; i < k; i++) { const o = 5 * i, e = sum.get(t[o + 3]); if (e) { e[0] += t[o + 4]; e[1]++; } else sum.set(t[o + 3], [t[o + 4], 1]); }
    return [...sum].sort((a, b) => b[1][0] - a[1][0]).slice(0, Math.floor(room / 3)).flatMap(([a, [own, times]]) => [a, own, times]);
  }

  // how often each instruction from a up to b was carried out in the recorded frame
  howOften(a, b) { const out = new Array(Math.max(0, b - a)).fill(0), { pcs, n } = this; for (let k = 0; k < n; k++) { const i = pcs[k] - a; if (i >= 0 && i < out.length) out[i]++; } return out; }

  // ---------------------------------------------------------------- supposing
  //
  // What if something had not happened, or if something had been said that was not? The
  // second machine lives on from moment k with the world's answer changed there, and all
  // later answers as they were, up to moment `until`. What the world writes in this other
  // history is kept, so that it can take the place of ours.

  suppose(k, leaveOut, until, text) {
    this.showPicture(until); const w = this.p.M[70], h = this.p.M[71], truth = this.p.M.slice(0xE00000, 0xE00000 + w * h);
    this.seek(k); this.frame = -1; this.n = 0;
    this.afresh(); this.pVersion = -1;                    // (there other code may come to stand where it has met some already)
    this.supposed = { k, leaveOut, text, until, truth, w, h, j: k, fate: 0, tape: [], at: [], from: [] };
    this.j = -1; this.painted = -1;                       // what it lives from now on is no moment of ours
  }

  // what the world wrote between moment j and the next: [instruction number, address, words]
  written(j) {
    const t = this.tape, out = [], stop = j + 1 < this.count ? this.from[j + 1] : this.end;
    for (let e = this.from[j]; e < stop; e += 4 + t[e + 3]) out.push([t[e + 1] * TWO31 + t[e], t[e + 2], Array.from(t.subarray(e + 4, e + 4 + t[e + 3]))]);
    return out;
  }

  // live one frame of the other history
  supposeFrame() {
    const s = this.supposed, p = this.p, j = s.j, all = this.written(j);
    const tell = (a, words) => { s.tape.push(p.icount % TWO31, Math.floor(p.icount / TWO31), a, words.length, ...words); words.forEach((w, i) => { p.M[(a + i) & LAST_WORD] = w; }); };
    let answer = all.filter((r) => r[0] === this.at[j]).map((r) => [r[1], r[2]]); const others = all.filter((r) => r[0] !== this.at[j] && r[1] === 65), found = all.filter((r) => r[0] !== this.at[j] && r[1] !== 65);
    if (j === s.k) {
      const events = (answer.find((r) => r[0] === 128) || [0, []])[1].slice();
      if (s.leaveOut >= 0) events.splice(4 * s.leaveOut, 4);
      answer = answer.filter((r) => r[0] !== 80 && r[0] !== 128);
      if (s.text) { answer = answer.filter((r) => r[0] !== VOICE); answer.push([VOICE, textWords(s.text)]); events.push(9, (0x80000000 | VOICE) | 0, 0, 0); }
      answer.push([80, [events.length / 4]]); if (events.length) answer.push([128, events]);
    }
    for (const [a, words] of answer) tell(a, Array.from(words));
    for (;;) {
      p.run(ENDLESS); if (!p.halted) { s.fate = 2; return; }
      const what = p.M[64];
      if (what === 1 || what === 2) break;
      if (what === 3) p.invalidate(p.M[65], p.M[66]);
      else if (what === 5) { s.fate = 3; return; }
      else if (what === 8 && [13, 14, 18].includes(p.M[65])) { const to = p.M[69], r = found.shift(); if (r) tell((to & LAST_WORD) + 1, r[2]); const n = others.shift(); tell(65, n ? n[2] : [0]); }
      else if (what === 7 || what === 8 || what === 14 || what === 17 || what === 18) { const r = others.shift(); tell(65, r ? r[2] : [0, 0, 0, 0, 0]); }   // questions about the past get the answers they got
      else if (what === 19) { const r = found.shift(); if (r) tell(p.M[65], r[2]); }   // and what a copy found is the same, wherever it is put
    }
    s.j++; s.at.push(p.icount); s.from.push(s.tape.length);
    if (s.j >= s.until) s.fate = 1;
  }

  // -1: how it would be, -2: how it is, -3: how it would be, dimmed where that is no different
  showSupposed(which) {
    const s = this.supposed; if (!s) return [0, 0, -1];
    const P = this.m.M, n = s.w * s.h, from = this.p.M, o = 0xE00000; let differ = 0;
    if (from[70] !== s.w || from[71] !== s.h || P[70] !== s.w || P[71] !== s.h) return [s.w, s.h, -1];
    for (let i = 0; i < n; i++) { const a = from[o + i], b = s.truth[i]; if (a !== b) differ++; P[o + i] = which === -2 ? b : which === -1 || a !== b ? a : ((a >>> 2) & 0x3f3f3f) | (255 << 24); }
    return [s.w, s.h, differ];
  }

  // Let the other history be ours from now on.
  becomeSupposed() {
    const s = this.supposed, m = this.m, p = this.p, base = this.from[s.k], k = s.k + s.at.length;
    m.M.set(p.M); m.R.set(p.R.subarray(0, 16)); m.pc = p.pc; m.icount = p.icount; m.halted = true; m.flush();
    while (this.tape.length < base + s.tape.length) { const t = new Int32Array(this.tape.length * 2); t.set(this.tape); this.tape = t; }
    this.tape.set(s.tape, base); s.at.forEach((c, i) => { this.at[s.k + 1 + i] = c; this.from[s.k + 1 + i] = base + s.from[i]; this.code[s.k + 1 + i] = ++this.version; });
    this.count = k; this.end = this.from[k]; this.supposed = null; this.pending = k;
    this.marks = this.marks.filter((x) => x.k <= s.k); this.changes = this.changes.filter((x) => x < s.k);
  }

  // The last thing done in the world before place i of moment k: a press, a key, or a text put in.
  deedBefore(k, i) {
    for (let j = Math.min(k, this.count - 1); j >= 0; j--) {
      const r = this.written(j).find((x) => x[0] === this.at[j] && x[1] === 128); if (!r) continue;
      for (let e = Math.min(r[2].length / 4, j === k ? i : 99) - 1; e >= 0; e--) if ([2, 5, 11].includes(r[2][4 * e])) return [j, e, ...r[2].slice(4 * e, 4 * e + 4)];
    }
    return [-1, 0, 0, 0, 0, 0];
  }

  // ---------------------------------------------------------------- testing this machine

  // how many words of memory, and of the picture, are not as they are in `other`
  unlike(other) {
    const M = this.p.M; let n = 0;
    for (let i = 0, e = KEPT_PAGES * LEAF; i < e; i++) if (M[i] !== other[i]) n++;
    for (let i = 0xE00000, e = i + M[70] * M[71]; i < e; i++) if (M[i] !== other[i]) n++;
    return n;
  }

  // Does the fast body do what the slow one does? One frame is lived in both ways.
  // Returns the number of its instructions, and of words that came out differently.
  bothBodies(k) {
    this.seek(k); this.live(); const fast = this.p.M.slice(), R = this.p.R.slice(0, 16), count = this.p.icount;
    this.recordFrame(k); let differ = this.unlike(fast) + (this.p.icount === count ? 0 : 1);
    for (let i = 1; i < 16; i++) if (R[i] !== this.p.R[i]) differ++;
    return [this.n, differ];
  }

  // Is the past the same when it is lived again? From the first mark (or one that is not
  // too long ago) to the last, where every word is compared with what was kept then. Goes on
  // for some milliseconds. Returns frames lived and to live, millions of instructions, and
  // at the end how many words came out differently; until then -1.
  relive(ms) {
    const stop = performance.now() + ms; let r = this.reliving;
    if (!r) {
      const b = this.marks[this.marks.length - 1]; let a = this.marks[0];
      for (const m of this.marks) if (m !== b && b.at - a.at > PATIENT) a = m;
      r = this.reliving = { a, b, j: -1 };
    }
    const { a, b } = r, said = (differ) => [this.j - a.k, b.k - a.k, Math.round((b.at - a.at) / 1e6), differ];
    if (r.j < 0 || this.j !== r.j || this.p.icount !== this.at[r.j]) this.restore(a);   // (somebody else may have used the second machine)
    while (this.j < b.k) { if (performance.now() > stop) { r.j = this.j; return said(-1); } this.live(); }
    const M = this.p.M; let differ = this.p.icount === b.at ? 0 : 1;
    for (let i = 0, e = KEPT_PAGES * LEAF; i < e; i++) if (M[i] !== this.valueIn(b, i)) differ++;
    this.reliving = null; this.frame = -1; this.n = 0;
    return said(differ);
  }

  // ---------------------------------------------------------------- answering questions

  // The machine asks with a question number and two arguments; returns the words to answer.
  answer(q, x, y, z = 0, t = 0) {
    if (q === 0) { this.armed = true; return [0]; }
    // (a frame that is wanted is recorded when somebody first asks about it; some questions are about other things)
    if (q === 7) this.pending = undefined;
    else if (this.pending !== undefined && ![8, 10, 11, 12, 15, 16, 17].includes(q)) { const k = this.pending; this.pending = undefined; if (this.j === k && k + 1 < this.count) { this.begin(k); this.live(true); } else this.recordFrame(k); }
    switch (q) {
      case 1: return [this.n, this.frame, this.count, Math.floor(this.first / 1e6) | 0, this.first % 1e6];
      case 2: { if (x < 0 || x >= this.n) return [-1, 0, 0, 0]; const pc = this.pcs[x], w = this.p.M[pc & LAST_WORD]; return (w >>> 27) === 16 ? [pc, this.sNew[this.vals[x]], w, this.sAddr[this.vals[x]]] : [pc, this.vals[x], w, 0]; }
      case 3: { const k = this.lastSet(x, y); return [k, x === 0 ? 0 : k < 0 ? this.R0[x] : this.vals[k]]; }
      case 4: { const k = this.lastStore(x & LAST_WORD, y); return k < 0 ? [-1, 0, 0] : [this.sAt[k], this.sNew[k], this.sOld[k]]; }
      case 5: return [this.wordAt(x & LAST_WORD, y)];
      case 6: return [this.lookBack(x & LAST_WORD), this.frame];
      case 7: this.recordFrame(x); return [this.n];
      case 9: { const { pcs } = this; let k = Math.min(y, this.n) - 1; while (k >= 0 && (pcs[k] < x || pcs[k] >= z)) k--; return [k]; }
      case 8: { const k = Math.max(0, Math.min(this.count - 1, x)), o = this.from[k]; return [this.timeOf(k), this.count, Math.floor(this.at[k] / 1e6) | 0, o | 0]; }
      case 10: this.suppose(Math.max(0, x), y, Math.max(x + 1, Math.min(this.count - 1, z)), t ? readText(this.m, t) : null); return [this.supposed.until];
      case 11: { const s = this.supposed, stop = performance.now() + y; do { if (!s.fate) this.supposeFrame(); } while (!s.fate && performance.now() < stop); return [s.j, s.fate]; }
      case 12: return this.deedBefore(x, y);
      case 13: case 14: case 18: {                        // into the array at t, as much as it holds
        const a = t & LAST_WORD, room = this.m.M[a] >>> 10, out = q === 13 ? this.callsWithin(x, y, z, room - 3) : q === 14 ? this.ownWork(room) : this.howOften(x, Math.min(y, x + room)); this.write(a + 1, out); return [out.length];
      }
      case 15: return this.bothBodies(Math.max(0, Math.min(x, this.count - 2)));
      case 16: this.markNext = true; this.reliving = null; return [0];
      case 17: return this.relive(x);
      default: return [0];
    }
  }

  // milliseconds on the machine's clock when moment k was answered
  timeOf(k) { const e = this.from[k]; return e < this.end && this.tape[e + 2] === 70 ? this.tape[e + 4 + 3] : 0; }

  // Show the picture of moment k in the present machine's picture. Pictures are not history:
  // they follow from it, so this is not written on the tape.
  showPicture(k) {
    if (k < 0) return this.showSupposed(k);
    k = Math.max(1, Math.min(this.count - 1, k));
    if (this.painted !== k) { this.frame = -1; this.n = 0; this.seek(k - 1); this.live(); }   // a mark holds no picture: live through its making
    this.m.M.set(this.p.M.subarray(0xE00000, 0xE00000 + this.p.M[70] * this.p.M[71]), 0xE00000);
    return [this.p.M[70], this.p.M[71]];
  }

  // Make moment k the present. What came after it is no more.
  returnTo(k) {
    this.seek(k);
    const m = this.m, p = this.p;
    m.M.set(p.M); m.R.set(p.R.subarray(0, 16)); m.pc = p.pc; m.icount = p.icount; m.halted = true; m.flush();
    this.count = k; this.end = this.from[k]; this.version++; this.n = 0; this.frame = -1; this.pending = k;   // (a recording may have been awaited then)
    p.flush(); this.pVersion = this.version;              // (it has met code that never was now, and other code will stand there)
    this.marks = this.marks.filter((x) => x.k <= k); this.changes = this.changes.filter((x) => x < k);
  }
}
