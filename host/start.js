// Starts Henge in a browser: unpack the memory image, open the door, run.
'use strict';
import { Machine } from './machine.js';
import { Door } from './door.js';
import { Past } from './past.js';
import { packPages, unpackPages, inflate, deflate, fromBase64, toBase64 } from './image.js';

const $ = (id) => document.getElementById(id);
const say = (text) => { const n = $('note'); if (n) n.textContent = text; };

export async function start() {
  try {
    const m = new Machine();
    const pages = await inflate(fromBase64($('image').textContent));
    unpackPages(pages, m.M);
    const state = JSON.parse($('state').textContent);
    state.registers.forEach((v, i) => { m.R[i] = v; }); m.pc = state.pc; m.icount = state.icount; m.halted = true;
    m.warm(state.warm || []);
    const little = (navigator.deviceMemory || 8) < 4, past = new Past(m, pages, little ? 3 : 10); if (little) past.longest = 1 << 25;
    past.moment();
    const door = new Door(m, past, $('plain'));
    door.waiting = 1;
    door.onSave = (raised) => (raised ? write(raised.pages, raised.state, 'henge-new.html') : save(m));
    const busy = $('busy'), tell = (words) => { busy.textContent = words; busy.style.display = words ? 'block' : 'none'; }; busy.addEventListener('click', () => door.giveUp());
    door.onBusy = (yes) => tell(yes ? 'This is taking long, and may never end. Press Escape, or tap here, to go back to before it was asked.' : '');
    door.onStopped = (why) => tell(`No picture can be made any more: ${why}. Press Escape, or tap here, to go back to before the last change.`);
    window.henge = { m, door, past };
    if ($('note')) $('note').remove();                    // a saved copy has none
    door.onPlace = (place) => { try { history.replaceState(null, '', place ? '#' + encodeURI(place) : location.pathname + location.search); } catch { /* then the address stays as it is */ } };
    addressed(door); window.addEventListener('hashchange', () => addressed(door));
    door.run();
  } catch (e) { say('Henge could not start: ' + e.message); throw e; }
}

// What stands behind the # in the address is the name of a place, or a link as they are written on
// pages (def:the_law, theorem:rev_rev), or a letter (letter:...). The world is asked to go there, or
// to put the letter where it can be read; it is told a text, never anything to carry out.
function addressed(door) {
  let place = ''; try { place = decodeURI(location.hash.slice(1)); } catch { return; }
  if (place && place.length < 12000) door.say(`follow "${(/^[a-z]+:/.test(place) ? place : 'thing:' + place).replace(/[\\"]/g, '\\$&').replace(/\r/g, '').replace(/\n/g, '\\n')}"`);
}

// Keep the machine as it is now. Memory and registers are taken together, before anything is awaited: the
// machine keeps running during compression.
function save(m) { return write(packPages(m.M, (p) => p >= 0xE00000 / 1024), { registers: [...m.R.subarray(0, 16)], pc: m.pc, icount: m.icount, warm: [] }, 'henge.html'); }

// Write a copy of this file that holds these pages and this state.
async function write(pages, state, name) {
  const image = toBase64(await deflate(pages)), told = JSON.stringify(state);
  const parts = ['<!doctype html>\n', document.documentElement.outerHTML];
  let html = parts.join('').replace(/(<script[^>]*id="image"[^>]*>)[^<]*/, (_, a) => a + '\n' + image + '\n').replace(/(<script[^>]*id="state"[^>]*>)[^<]*/, (_, a) => a + told);
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
