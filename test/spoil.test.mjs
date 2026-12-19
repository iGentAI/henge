// Somebody who does not know what he does changes definitions at random, at their stones, and looks about for a while.
// What makes no sense has to be refused, and then nothing has happened. All else is set right again by the same
// means; or, if the change has hit the very tools for that, it is undone by going back, as the page does it
// (see `giveUp` in host/door.js). Afterwards every point of the opening has to be as it was: so nothing that was
// made with a spoilt definition is kept anywhere. (What the compiler needs is tried in a copy first, see
// src/59-copies.sn: so it stays able to set things right.) For longer:  node test/spoil.test.mjs <seed> <changes>
// (The proofs are left out here: follow.test.mjs is about them.)
import assert from 'node:assert/strict';
import { wake } from './look.mjs';

const [seed0, trials] = [1, 40].map((v, i) => +(process.argv[2 + i] || v)), t0 = performance.now(), W = 1280, H = 800;
let seed = seed0 * 104729 + 7; const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return Math.floor(seed / 4294967296 * n); }, pick = (a) => a[rnd(a.length)];
const s = wake(W, H), { m, past } = s, run = m.run.bind(m); m.run = (n, exact) => run(Math.min(n, 8e9), exact);   // (more than that is taken for endless)
const quoted = (t) => '"' + t.replace(/[\\"]/g, '\\$&').replace(/\n/g, '\\n') + '"', say = (e) => { const r = s.say(e); if (r === null || r.startsWith('!')) throw new Error(`${e.slice(0, 120)}: ${r}`); return r.replace(/ : [^:]*$/, ''); };

s.clock = 1797000000; s.step([[7, 0, 0, 0]]); say('stillness := True');   // (the sun and the moon stand still meanwhile)
// as a visitor does it: at the stone, by its editor; what is said then at the stone
say('add_definition ' + quoted('rewrite_stone name text = match tbl_get stones name with\n  | Some (s : Stone) ->\n    let e = new_editor text False\n    s.editor <- Some e\n    change_stone s e\n    s.editor <- None\n    s.message\n  | None -> fail "no stone"'));
const copy_is_back = () => { for (let k = 0; say('away.away_doing') !== '""'; k++) { if (k > 4000) throw new Error('the copy does not come back'); for (let i = 0; i < 4; i++) s.step(); } };
const put = (name, text) => { const said = say(`rewrite_stone "${name}" ${quoted(text)}`); if (!/^"The compiler needs this too\. So/.test(said)) return said; say('away.patience_ms <- 4000'); copy_is_back(); return say(`match tbl_get stones "${name}" with | Some s -> s.message | None -> "none"`); };
say('add_definition "at_the_opening () = (curtain := None; focus := None; walk_at := 0 - 1; flight := None; inquiry.stage <- 0; inquiry.pointing <- False; finder.finding <- False; the_web := None; stillness := True; hovered := \\"\\"; restless_until := 0; rewind.playing <- False; trouble := \\"\\"; (match !the_henge with | Some (h : Show) -> h.remark <- \\"\\" | None -> ()); show_opening ())"');
// (a copy that surveys the ground for a spoilt plan is not waited for)
const opening = () => { for (let k = 0; k < 9 && say('(away.away_doing, !ground_wanted)') !== '("", False)'; k++) { say('(if away.away_doing != "" then let_copy_go ())'); for (let i = 0; i < 4; i++) s.step(); } say('at_the_opening ()'); for (let i = 0; i < 6; i++) s.step([[1, 640, 795, 0]]); let h = 7; for (let i = 0xE00000, e = i + W * H; i < e; i++) h = (Math.imul(h, 31) + m.M[i]) | 0; return `${h} ${s.say('!trouble')}`; };

// the definitions that have a stone, but for those that theorems speak of
const PROOFS = ['lintel', 'notation', 'logic', 'tactics', 'theorems', 'certainty', 'walking', 'reading', 'meaning', 'working', 'a-day', 'dawn', 'the-month', 'in-numbers', 'always', 'one-page', 'programs', 'circuits', 'mechanism', 'workbench', 'henge', 'first'], names = [];
for (let i = 0, n = +say('(!the_world).ids.count'); i < n; i += 8) for (const [name, home] of JSON.parse(say(`map (\\(g : Global) -> [g.gname, g.home]) (filter (\\(g : Global) -> g.source != "" && not (is_none (tbl_get stones g.gname))) (take 8 (drop ${i} (vec_list (!the_world).ids))))`))) if (!PROOFS.includes(home)) names.push(name);
const source = (n) => { const g = `(match get_global "${n}" with | Some (g : Global) -> g.source | None -> fail "none")`, size = +say(`str_len ${g}`); let out = ''; for (let i = 0; i < size; i += 500) out += JSON.parse(say(`str_sub ${g} ${i} ${Math.min(500, size - i)}`)); return out; };

// one word of it becomes another of the same kind: a number, a sign, or a name that occurs in it
const SIGNS = [['+', '-', '*'], ['<', '>', '<=', '>=', '==', '!='], ['&&', '||'], ['.&.', '.|.', '.^.'], ['<<', '>>', '>>>'], ['/', '%']], WORDS = ['let', 'if', 'then', 'else', 'match', 'with', 'for', 'to', 'do', 'while', 'mut', 'try', 'downto'];
const spoilt = (text) => {
  const words = [...text.matchAll(/--[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])'|[A-Za-z_][A-Za-z0-9_']*|0x[0-9a-fA-F]+|\d+|[-+*/%<>=!&|.^:]+|\S/g)].filter((x) => !/^(--|"|')/.test(x[0]) && x.index > text.indexOf('='));
  const own = [...new Set(words.map((x) => x[0]).filter((w) => /^[a-z_]/.test(w) && !WORDS.includes(w)))];
  for (let k = 0; k < 60 && words.length; k++) {
    const x = pick(words), w = x[0], signs = SIGNS.find((l) => l.includes(w)), other = /^\d/.test(w) ? pick(['0', '1', '(0 - 1)', '2', '7', '100', '65536', '1000000']) : signs ? pick(signs) : own.includes(w) ? pick(own) : w;
    if (other !== w) return [text.slice(0, x.index) + other + text.slice(x.index + w.length), `${w} → ${other}`];
  }
  return null;
};

const was = opening(); assert.equal(opening(), was); const count = { refused: 0, harmless: 0, 'in trouble': 0, stopped: 0, endless: 0, 'set right': 0, 'undone by going back': 0 };
const back_to = (k) => { past.returnTo(k); past.moment(); s.away = null; count['undone by going back']++; };
for (let k = 0; k < trials; k++) {
  const name = pick(names), text = source(name), change = spoilt(text); if (!change) continue;
  const [other, how] = change, about = `${name}: ${how}`, before = past.count - 1, changes = past.changes.length; let state = '', said = '';
  try { said = put(name, other); } catch (e) { state = /still running/.test(e.message) ? 'endless' : 'stopped'; }
  if (!state && !/^"in place/.test(said)) { count.refused++; assert.equal(source(name), text, `${about} was refused, and yet`); continue; }
  // go somewhere, click somewhere, look at something
  if (!state) try {
    s.step(); say(`go_to_stop ${1 + rnd(22)}`); for (let i = 0; i < 30; i++) s.step(i % 10 === 5 ? [[1, rnd(W), rnd(H), 0]] : []);
    say(pick(['follow "code:mulq"', 'open_finder ()', 'ask_why 400 300', 'look_back ()', 'follow "theorem:rev_rev"', 'follow "place:everything"'])); for (let i = 0; i < 12; i++) s.step();
    state = s.say('!trouble') === '"" : String' ? 'harmless' : 'in trouble';
  } catch (e) { state = /still running/.test(e.message) ? 'endless' : /stopped/.test(e.message) ? 'stopped' : 'in trouble'; }
  count[state]++;
  if (state === 'stopped' || state === 'endless') back_to(past.changes.length > changes ? past.changes.at(-1) : before);
  // (what is under a curtain is not asked after copies)
  else try { say('at_the_opening ()'); assert.match(put(name, text), /^"in place/); for (let i = 0; i < 3; i++) s.step(); assert.equal(source(name), text); count['set right']++; } catch { back_to(before); }
  assert.equal(opening(), was, `the opening looks different after ${about} (${state})`);
}
assert.ok(count.refused > 0 && count['set right'] > 0);
console.log(`spoil: ${trials} senseless changes: ${Object.entries(count).map(([a, b]) => `${b} ${a}`).join(', ')}; and the opening always the same in every point; ${((performance.now() - t0) / 1000).toFixed(0)} s`);
