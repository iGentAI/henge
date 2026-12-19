// The Door: everything that passes between the machine and the world.
//
// The machine runs until it halts with a request in word 64. The world answers by writing
// memory and lets it run again. It is touched at no other time, so the sequence of what
// was written at each halt determines everything the machine ever does. Every such write
// goes through the past (past.js), which remembers it.
'use strict';
import { CODEPAGE, decode, encode } from './codepage.js';
import { Elsewhere } from './copy.js';

export const ASK = { FRAME: 1, WAIT: 2, CODE: 3, SOUND: 4, STOPPED: 5, SNAPSHOT: 6, PAST: 7, LOOK: 8, RETURN: 9, SAVE: 10, COPY: 11, REPLY: 12, NOTE: 13, RECALL: 14, KEEP: 15, ADDRESS: 16, SPLIT: 17, AWAY: 18, TAKE: 19, LET_GO: 22 };
export const PICTURE = 0xE00000, PICTURE_WORDS = 0x200000;
const MAX_EVENTS = 30;
const LONG_WAIT = 4000;                                     // milliseconds before something may be called endless

// What the world writes when it answers a frame: the window, the time, and events. An event
// is four numbers, or {say: text}: a text put where the machine can find it; or {paste: text}, the
// same for a text that somebody puts in.
export const VOICE = 0xDFF000, LONGEST_TEXT = 16000;
export function answers(a) {
  const out = [[70, [a.w, a.h, a.scale, a.time, a.clock, a.zone]], [80, [a.events.length]]], words = [];
  for (const e of a.events) {
    if (!Array.isArray(e)) { out.push([VOICE, textWords(e.say ?? e.paste)]); words.push(e.say === undefined ? 11 : 9, (0x80000000 | VOICE) | 0, 0, 0); } else for (let k = 0; k < 4; k++) words.push(e[k] | 0);
  }
  if (words.length) out.push([128, words]);
  return out;
}
export function textWords(text) {
  const s = encode(text).slice(0, LONGEST_TEXT), size = (s.length + 3) >> 2, w = new Int32Array(size + 1);
  w[0] = (size << 10) | ((size * 4 - s.length) << 8) | 252;
  for (let i = 0; i < s.length; i++) w[1 + (i >> 2)] |= s.charCodeAt(i) << ((i & 3) << 3);
  return w;
}

export const readText = (m, p) => { const a = p & 0xffffff, h = m.M[a], n = ((h >>> 10) << 2) - ((h >>> 8) & 3); return decode(m.bytes.subarray((a + 1) * 4, (a + 1) * 4 + n)); };

export class Door {
  constructor(machine, past, canvas) {
    this.m = machine; this.past = past; this.canvas = canvas; this.ctx = canvas.getContext('2d', { alpha: false });
    this.events = []; this.start = performance.now(); this.waiting = null; this.audio = null;
    this.bytes = new Map(CODEPAGE.map((c, i) => [c, 128 + i]));
    this.resize(); this.listen(); this.field();
    this.loop = this.loop.bind(this);
  }

  resize() {
    const w = Math.max(320, window.innerWidth), h = Math.max(240, window.innerHeight);
    this.scale = Math.min(window.devicePixelRatio || 1, Math.sqrt(PICTURE_WORDS / (w * h)) * 0.998);
    this.canvas.width = Math.floor(w * this.scale); this.canvas.height = Math.floor(h * this.scale);
    this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
    this.push(7, 0, 0, 0);
  }

  push(k, a, b, c) {
    const q = this.events, last = q[q.length - 1];
    if (k === 1 && last && last[0] === 1) { last[1] = a; last[2] = b; return; }              // only the latest position matters
    if ((k === 4 || k === 8) && last && last[0] === k) { if (k === 4) last[3] += c; else { last[1] += a; last[2] += b; } return; }
    if (q.length < 400) q.push([k, a, b, c]);
  }

  listen() {
    const c = this.canvas, at = (e) => [Math.round(e.clientX * this.scale), Math.round(e.clientY * this.scale)];
    const mods = (e) => (e.shiftKey ? 1 : 0) | (e.ctrlKey || e.metaKey ? 2 : 0) | (e.altKey ? 4 : 0);
    const touches = new Map(); let pinch = null;
    c.addEventListener('pointermove', (e) => {
      if (touches.has(e.pointerId)) {
        touches.set(e.pointerId, e);
        if (touches.size === 2) {
          const [p, q] = [...touches.values()], d = Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY), x = (p.clientX + q.clientX) / 2, y = (p.clientY + q.clientY) / 2;
          if (pinch) { this.push(8, (pinch.x - x) * this.scale, (pinch.y - y) * this.scale, 0); this.push(4, x * this.scale, y * this.scale, Math.round(-Math.log2(d / pinch.d) * 65536 / 180)); }
          pinch = { d, x, y }; return;
        }
      }
      this.push(1, ...at(e), e.buttons);
    });
    c.addEventListener('pointerdown', (e) => {
      this.byTouch = e.pointerType === 'touch'; c.setPointerCapture(e.pointerId); if (!this.byTouch) c.focus(); if (this.audio) this.audio.resume();
      if (e.pointerType === 'touch') { touches.set(e.pointerId, e); if (touches.size === 2) { this.push(3, ...at(e), 0); pinch = null; return; } if (touches.size > 2) return; this.push(1, ...at(e), 0); }
      this.push(2, ...at(e), e.button | (mods(e) << 4)); e.preventDefault();
    });
    const up = (e) => { const two = touches.size >= 2; touches.delete(e.pointerId); pinch = null; if (!two) this.push(3, ...at(e), e.button); if (!two && e.pointerType === 'touch') this.showKeys(e); };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1, dx = e.deltaX * unit, dy = e.deltaY * unit;
      if (e.ctrlKey) this.push(4, ...at(e), Math.round(dy * 6));                            // pinch on a touchpad
      else if (dx !== 0 || (e.deltaMode === 0 && Math.abs(dy) < 50)) this.push(8, dx * this.scale, dy * this.scale, 0);   // two fingers on a touchpad
      else this.push(4, ...at(e), Math.round(dy));
    }, { passive: false });
    window.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229) return;                                         // the field will tell what comes of it
      const ch = e.key.length === 1 || this.bytes.has(e.key) ? (e.key.charCodeAt(0) < 127 ? e.key.charCodeAt(0) : this.bytes.get(e.key) || 0) : 0;
      const ctrl = e.ctrlKey || e.metaKey;
      if (e.key === 'Escape' && (this.busy() > LONG_WAIT || this.waiting === ASK.STOPPED)) { this.giveUp(); e.preventDefault(); return; }
      if (ctrl && ['v', 'r', 't', 'w', 'n', 'l', 'i', 'j'].includes(e.key.toLowerCase())) return;       // leave these to the browser
      if (/^F\d/.test(e.key)) return;
      e.preventDefault(); this.push(5, e.keyCode, ch, mods(e));
    });
    window.addEventListener('keyup', (e) => this.push(6, e.keyCode, 0, mods(e)));
    // (a long text comes in pieces, one for each frame; tabs are two blanks here)
    window.addEventListener('paste', (e) => { e.preventDefault(); const text = e.clipboardData.getData('text').replace(/\r/g, '').replace(/\t/g, '  ').slice(0, 200000); for (let i = 0; i < text.length; i += LONGEST_TEXT) this.events.push({ paste: text.slice(i, i + LONGEST_TEXT) }); });
    window.addEventListener('resize', () => this.resize());
  }

  blit() {
    const w = this.m.M[70], h = this.m.M[71];
    if (w * h > 0 && w === this.canvas.width && h === this.canvas.height) this.ctx.putImageData(new ImageData(new Uint8ClampedArray(this.m.memory.buffer, this.m.M.byteOffset + PICTURE * 4, w * h * 4), w, h), 0, 0);
  }

  sound(p, n, rate) {
    this.audio = this.audio || new (window.AudioContext || window.webkitAudioContext)();
    const b = this.audio.createBuffer(1, n, rate), d = b.getChannelData(0), a = p & 0xffffff;
    for (let i = 0; i < n; i++) d[i] = this.m.M[a + i] / 32768;
    const s = this.audio.createBufferSource(); s.buffer = b; s.connect(this.audio.destination); s.start();
  }

  // Say something to the machine in Sarsen; the answer comes back as text.
  say(text) { return new Promise((done) => { this.onReply = (r) => { this.onReply = null; done(r); }; this.events.push({ say: text }); }); }

  // (a page that came over plain http is given no clipboard; then it goes the old way)
  copy(text) {
    const old = () => { const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position: fixed; opacity: 0'; document.body.append(t); t.select(); document.execCommand('copy'); t.remove(); this.canvas.focus(); };
    if (navigator.clipboard) navigator.clipboard.writeText(text).catch(old); else old();
  }

  // A device without keys shows some as soon as a field of the page has the focus. So there is such a
  // field, which nobody sees; and whatever changes in it the machine is told as keys that were struck.
  // In front of what is written stand some blanks, so that there is always something to erase.
  field() {
    const f = this.keys = document.getElementById('keys'), BLANKS = ' '.repeat(40); let was = BLANKS;
    const begin = () => { f.value = was = BLANKS; f.setSelectionRange(was.length, was.length); };
    f.addEventListener('focus', begin);
    f.addEventListener('input', (e) => {
      const now = f.value; let i = 0; while (i < was.length && i < now.length && was[i] === now[i]) i++;
      for (let k = was.length; k > i; k--) this.push(5, 8, 0, 0);
      const more = now.slice(i); was = now;
      if (more.length > 20) this.events.push({ paste: more });
      else for (const c of more) { const b = c === '\n' ? 0 : c.charCodeAt(0) < 127 ? c.charCodeAt(0) : this.bytes.get(c) || 0; if (b || c === '\n') this.push(5, c === '\n' ? 13 : /[a-z0-9]/i.test(c) ? c.toUpperCase().charCodeAt(0) : 0, b, 0); }
      if (!e.isComposing && (now.length > 400 || now.length < BLANKS.length)) begin();
    });
  }

  // Show the keys, or put them away, as the machine has said. Some browsers allow this only while a
  // finger is just being lifted (`at` says where): so it is done then, and after the next picture as well.
  showKeys(at) {
    const f = this.keys, here = document.activeElement === f;
    if (this.m.M[76] !== 1) { if (here) f.blur(); return; }
    if (here && !at) return;
    if (at) { f.style.left = at.clientX + 'px'; f.style.top = at.clientY + 'px'; if (here) f.blur(); }
    f.focus({ preventScroll: !at });
  }

  // as many events as fit, and at most one text, which has only one place
  takeEvents() {
    let n = Math.min(this.events.length, MAX_EVENTS), k = this.events.findIndex((e) => !Array.isArray(e));
    if (k >= 0) n = Math.min(n, k + 1);
    return this.events.splice(0, n);
  }

  reply() {
    const d = new Date();
    const a = { time: Math.round(performance.now() - this.start), clock: Math.floor(d.getTime() / 1000), zone: -d.getTimezoneOffset(), w: this.canvas.width, h: this.canvas.height, scale: Math.round(this.scale * 256), events: this.takeEvents() };
    for (const [at, words] of answers(a)) this.past.write(at, words);
  }

  run() { requestAnimationFrame(this.loop); }

  // One turn of the browser's frame. The machine runs for at most some 14 milliseconds, so
  // that the browser stays responsive. If its frames take longer than a turn, what is left of
  // the turn in which one was finished is used for the next; else it would wait, and a frame
  // that takes a little more than one turn would always cost two.
  loop() {
    requestAnimationFrame(this.loop);
    // (a copy that has no thread of its own gets some of the time here, and more while nothing moves)
    if (this.away) this.away.go(this.waiting === ASK.WAIT && !this.events.length ? 12 : 4);
    const m = this.m, until = performance.now() + 14; let shown = false;
    for (;;) {
      // (a machine that has stopped gets no answer any more; only `giveUp` leads on from there)
      if (this.waiting === ASK.STOPPED || (this.waiting === ASK.WAIT && !this.events.length)) return;
      if (this.waiting !== null) {
        if (shown && !this.slow) return;                                                    // one picture a turn is enough
        this.reply(); this.waiting = null; this.since = performance.now(); this.turns = 0;
      }
      this.turns++;
      while (this.waiting === null && performance.now() < until) {
        m.run(1000000);
        if (!m.halted) continue;
        const what = m.M[64];
        if (what === ASK.FRAME || what === ASK.WAIT) {
          this.blit(); shown = true; this.slow = this.turns > 1; this.waiting = what; this.past.moment(); if (this.byTouch) this.showKeys();
        } else this.serve(what, m.M[65], m.M[66], m.M[67]);
      }
      if (this.waiting === null || performance.now() >= until) break;
    }
    if (this.onBusy && this.waiting !== ASK.STOPPED) this.onBusy(this.busy() > LONG_WAIT);
  }

  // how long the machine has been at work without asking for anything
  busy() { return this.waiting === null ? performance.now() - this.since : 0; }

  // What does not end is undone: the machine goes back to the moment before it was last answered, and is told
  // so. If it is soon at it again, it goes back further. And if no picture can be made any more, or if it was
  // a change of a definition after which nothing comes to an end, it goes back to before that.
  giveUp() {
    const p = this.past, stopped = this.waiting === ASK.STOPPED, again = performance.now() - (this.gaveUp || -1e9) < 20000, change = p.changes[p.changes.length - 1];
    this.back = again ? this.back * 30 : stopped ? 60 : 1; this.gaveUp = performance.now(); let to = p.count - this.back;
    if (change !== undefined && (stopped || (again && p.timeOf(p.count - 1) - p.timeOf(change) < 300000))) to = change;
    p.returnTo(Math.max(0, to)); p.moment(); this.letGo();
    this.events = [[10, stopped ? 1 : 0, 0, 0]]; this.waiting = ASK.FRAME;
    if (this.onBusy) this.onBusy(false);
  }

  // Whoever goes back in time, or lets another story be so, has no copy under way there.
  letGo() { if (this.away) this.away.end(); this.away = null; }

  serve(what, a, b, c) {
    // (whatever goes wrong in looking back, such as a want of memory: the machine gets an answer)
    const told = (f) => { try { return f(); } catch (e) { console.warn(e); return [-1, 0, 0, 0, 0]; } };
    if (what === ASK.CODE) this.past.codeReplaced(a, b);
    else if (what === ASK.LOOK) this.past.write(65, told(() => this.past.answer(a, b, c, this.m.M[68], this.m.M[69])));
    else if (what === ASK.PAST) this.past.write(65, told(() => this.past.showPicture(a)));
    else if (what === ASK.RETURN) { if (a < 0) this.past.becomeSupposed(); else this.past.returnTo(a); this.past.moment(); this.letGo(); this.waiting = ASK.FRAME; }
    else if (what === ASK.SOUND) { try { this.sound(a, b, c); } catch (e) { console.warn(e); } } else if (what === ASK.COPY) this.copy(readText(this.m, a));
    else if (what === ASK.NOTE) console.log(readText(this.m, a));
    else if (what === ASK.RECALL) this.past.write(65, [0]);       // only the builder keeps things
    else if (what === ASK.KEEP) { /* likewise */ }
    else if (what === ASK.SAVE && this.onSave) { if (a !== 1) this.onSave(null); else if (this.raised) this.onSave(this.raised); }
    else if (what === ASK.ADDRESS && this.onPlace) this.onPlace(readText(this.m, a));
    else if (what === ASK.SPLIT) { const free = !this.away || this.away.state > 0; if (free) this.away = new Elsewhere(this.m, a, b); this.past.write(65, [free ? 1 : 0]); }
    else if (what === ASK.AWAY) { const w = this.away; this.past.write(65, w ? [w.state, w.words ? w.words.length : 0, w.far] : [3, 0, 0]); }
    else if (what === ASK.TAKE) { const w = this.away; if (w && w.words) this.past.write(a, w.words); if (w && w.raised) this.raised = w.raised; this.letGo(); }
    else if (what === ASK.LET_GO) this.letGo();
    else if (what === ASK.REPLY) { this.replied = readText(this.m, a); if (this.onReply) this.onReply(this.replied); }
    else if (what === ASK.STOPPED) { this.waiting = ASK.STOPPED; const why = readText(this.m, a); console.warn('stopped:', why); if (this.onStopped) this.onStopped(why); } else if (this.onAsk) this.onAsk(what, a, b, c);
  }
}
