// Copies: another machine like this one, for a while.
//
// Some work needs more room than a full world has left, or more time than anybody would wait. Then
// the machine is copied as it stands. The copy carries out one thing, leaves what it found, an
// array of words, and is gone. It runs in a thread of its own if the browser gives it one,
// otherwise in what time the pictures leave. The machine that asked is told those words as it is
// told anything else, through the past: so for its own story it does not matter where they were
// worked out, or how long that took. What a copy is for is the machine's business (src/59-copies.sn).
//
// A copy can also end in a new world: see Young.
'use strict';
import { Machine } from './machine.js';
import { answers, readText } from './door.js';
import { encode } from './codepage.js';
import { packPages } from './image.js';

const SCRATCH = 0xD80000 / 1024;                          // from this page on are scratch space and the picture: never kept
const TOO_MANY = 1e6;                                     // a copy that has halted so often, and found nothing, does not know any more how to tell

// A world that is being raised. In its memory is a first image and nothing else, and it begins at 0: it
// compiles all its chapters from the text that it has, lays out its plain, and asks for its first pictures.
// When it has painted a few it is ready. `kept` has what its raiser keeps for it, and what it wants to have
// kept: things that take long and always come out the same. The builder raises worlds by this (see
// build/build.mjs), and so does a world that has made a first image itself (src/61-raising.sn). As both tell
// it the same, the same comes of it.
export class Young {
  constructor(image, kept, tell = () => {}) {
    const m = this.m = new Machine(); m.M.set(image); this.kept = kept; this.tell = tell;
    this.pictures = 0; this.ready = false; this.wrong = null; this.answer();
  }

  answer() { for (const [at, words] of answers({ time: 16 * this.pictures, clock: 1797000000, zone: 0, w: 1280, h: 800, scale: 256, events: [] })) this.m.M.set(words, at); }

  // go on for so many instructions; returns how many there were
  some(n) { let done = 0; while (done < n && !this.ready && this.wrong === null) { done += this.m.run(n - done); if (this.m.halted) this.serve(); } return done; }

  serve() {
    const M = this.m.M, [what, a, b, c] = M.subarray(64, 68);
    if (what === 1 || what === 2) { if (++this.pictures > 6) this.ready = true; else this.answer(); }
    else if (what === 3) this.m.invalidate(a, b);
    else if (what === 5) this.wrong = readText(this.m, a);
    else if (what === 13) this.tell(readText(this.m, a));
    else if (what === 14) { const w = this.kept.get(readText(this.m, a)); if (!w) M[65] = 0; else if (c) M.set(w, b & 0xffffff); else M[65] = w.length; }
    else if (what === 15) this.kept.set(readText(this.m, a), M.slice(b & 0xffffff, (b & 0xffffff) + c));
  }

  // the world as it goes into a file: its pages, and the rest of its state
  asFile() {
    const m = this.m, warm = []; for (let a = 0; a < m.has.length; a++) if (m.has[a]) warm.push(a);
    return { pages: packPages(m.M, (p) => p >= SCRATCH), state: { registers: [...m.R.subarray(0, 16)], pc: m.pc, icount: m.icount, warm } };
  }
}

export class Copy {
  // the code at `entry` is carried out, on an empty stack that begins at `stack`
  constructor(memory, registers, entry, stack) {
    const m = this.m = new Machine(); m.M.set(memory); for (let i = 0; i < 16; i++) m.R[i] = registers[i];
    m.R[1] = 0; m.R[14] = stack; m.pc = entry; m.halted = true;
    this.state = 0; this.far = 0; this.words = null;      // 0 at work, 1 done, 2 it came to nothing
    this.halts = 0;
    this.kept = new Map(); this.young = null;             // what it keeps for a new world, and that world
  }

  // go on for so many milliseconds, or instructions
  go(ms) { const until = performance.now() + ms; while (!this.state && performance.now() < until) this.some(1e6); }
  some(n) { while (!this.state && n > 0) { if (this.young) n -= this.nurse(n); else { n -= this.m.run(n); if (this.m.halted) { if (++this.halts > TOO_MANY) this.state = 2; else this.serve(); } } } }

  serve() {
    const M = this.m.M, what = M[64], a = M[65], n = M[66];
    if (what === 3) this.m.invalidate(a, n);
    else if (what === 14) M[65] = 0;                      // nobody has kept anything for it
    else if (what === 15) this.kept.set(readText(this.m, a), M.slice(n & 0xffffff, (n & 0xffffff) + M[67]));
    else if (what === 20) { this.words = M.slice(a & 0xffffff, (a & 0xffffff) + n); this.state = 1; }
    else if (what === 21) this.far = a;
    else if (what === 23) { this.young = new Young(M.slice(a & 0xffffff, (a & 0xffffff) + n), this.kept); this.m = null; }   // the copy has done its work
    else if (what === 1 || what === 2 || what === 5) this.state = 2;   // it waits for a visitor, or has stopped
    // (notes, sounds and the like go nowhere)
  }

  // Raise the new world. When it is ready, what the copy has found is how many million instructions that took.
  nurse(n) {
    const y = this.young, done = y.some(n); this.far = Math.round(y.m.icount / 1e6);
    if (y.wrong !== null) { this.words = Int32Array.from([0, ...[...encode(y.wrong)].map((c) => c.charCodeAt(0))]); this.state = 1; }
    else if (y.ready) { this.words = Int32Array.of(1, this.far); this.state = 1; }
    return Math.max(1, done);
  }
  raised() { return this.young && this.young.ready ? this.young.asFile() : null; }
}

// The whole script serves in both threads (see bundleHost in build/build.mjs): so it is kept here.
const SCRIPT = typeof document === 'undefined' || !document.currentScript ? null : document.currentScript.textContent;

export class Elsewhere {
  constructor(m, entry, stack) {
    this.state = 0; this.far = 0; this.words = null; this.raised = null; this.copy = null; this.thread = null;
    let told = { memory: m.M.slice(), registers: m.R.slice(0, 16), entry, stack };
    const here = () => { if (!told || this.state) return; this.end(); this.copy = new Copy(told.memory, told.registers, entry, stack); told = null; };
    if (!SCRIPT || typeof Worker === 'undefined') { here(); return; }
    try {
      const address = URL.createObjectURL(new Blob([SCRIPT], { type: 'text/javascript' })), w = this.thread = new Worker(address);
      w.onmessage = ({ data }) => { if (data.begun) { told = null; URL.revokeObjectURL(address); return; } Object.assign(this, data); if (this.state) this.end(); };
      // what did not even begin is done here; what broke off on the way came to nothing
      w.onerror = (e) => { e.preventDefault(); if (told) here(); else { this.state = 2; this.end(); } };
      w.postMessage(told);
    } catch { here(); }
  }
  go(ms) { const c = this.copy; if (!c || this.state) return; c.go(ms); this.far = c.far; if (c.state) { this.words = c.words; this.raised = c.raised(); this.state = c.state; this.copy = null; } }
  end() { if (this.thread) this.thread.terminate(); this.thread = null; this.copy = null; }
}

// what a thread does that is there for a copy
export function elsewhere() {
  self.onmessage = ({ data }) => {
    const c = new Copy(data.memory, data.registers, data.entry, data.stack); self.postMessage({ begun: true });
    const go = () => {
      c.go(200); if (!c.state) { self.postMessage({ far: c.far }); setTimeout(go, 0); return; }
      const raised = c.raised(); self.postMessage({ state: c.state, words: c.words, far: c.far, raised }, raised ? [raised.pages.buffer] : []);
    };
    go();
  };
}
