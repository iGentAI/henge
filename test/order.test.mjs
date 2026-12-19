// Values are computed in the order in which definitions mention each other. In the chapters on
// logic a text may speak of a constant that another value defines; the compiler does not see
// that, so the definition has to mention that value as well. This finds those that do not.
//   node test/order.test.mjs [json]     lists them; exit code 1 if there are any
import { chapters } from '../boot/run0.js';
const defs = new Map(), constants = new Map();
for (const c of chapters().filter((c) => /^(3[0-6]|4[4-9]|5\d)-.*\.sn$/.test(c.file))) {
  const text = c.text.replace(/^\s*--.*$/gm, '');
  for (const d of text.split(/\n(?=[a-z_][A-Za-z0-9_']*\b[^\n]*(?:=|:))/)) {
    const m = /^\s*([a-z_][A-Za-z0-9_']*)([^\n=:]*)(=|:)(?!=)/.exec(d); if (!m) continue;
    const old = defs.get(m[1]); defs.set(m[1], { name: m[1], file: c.file, text: (old ? old.text + '\n' : '') + d, value: m[2].trim() === '' });
  }
}
const strings = (t) => [...t.matchAll(/"((?:\\.|[^"\\])*)"/g)].map((m) => m[1]);
for (const d of defs.values()) {
  const own = (n) => { if (!constants.has(n)) constants.set(n, d.name); };
  for (const m of d.text.matchAll(/\b(?:name_for|recursive|wired_like|from_source|give_all)\s+"([^"]+)"/g)) own(m[1]);
  if (/\bmade_by\b/.test(d.text)) { const t = d.text.slice(d.text.indexOf('made_by')); for (const s of strings(t)) if (!/^[a-z]$/.test(s)) own(s); }
}
for (const n of ['ADD', 'SUB', 'MUL', 'MULH', 'DIV', 'REM', 'AND', 'OR', 'XOR', 'SHL', 'SHR', 'SAR', 'EQ', 'LT', 'LTU', 'LD', 'ST', 'JR', 'JAL', 'BZ', 'BNZ', 'LUI']) constants.set(n, 'op_codes');
const bare = (t) => t.replace(/"(?:\\.|[^"\\])*"/g, '""'), mentions = new Map();
for (const d of defs.values()) mentions.set(d.name, new Set([...bare(d.text).matchAll(/[a-z_][A-Za-z0-9_']*/g)].map((m) => m[0]).filter((n) => n !== d.name && defs.has(n))));
const reach = (n) => { const seen = new Set(), go = (x) => { for (const y of mentions.get(x) ?? []) if (!seen.has(y)) { seen.add(y); go(y); } }; go(n); return seen; };
const signs = { '∧': '∧', '∨': '∨', '¬': '¬', '⇒': '⇒', '⊕': '⊕', '∘': '∘', '<': '<', '+': '+', '*': '*', '∀': '∀', '∃': '∃', '++': 'append', '::': '::', '[]': '[]', if: 'if' };
let bad = 0; const list = [];
for (const d of defs.values()) if (d.value && /\b(name_for|recursive|theorem|term_of|statement|hty|tautology|con)\b/.test(bare(d.text))) {
  const can = reach(d.name), missing = new Map();
  for (const s of strings(d.text)) {
    const bound = new Set([...s.matchAll(/[λ∀∃]([^.]*)\./g)].flatMap((m) => m[1].replace(/\([^)]*\)/g, (x) => ' ' + x.slice(1).split(':')[0] + ' ').trim().split(/\s+/)));
    for (const m of s.matchAll(/[A-Za-z_][A-Za-z0-9_']*|\+\+|::|\[\]|[∧∨¬⇒⊕∘<+*∀∃]/g)) { const c = signs[m[0]] ?? m[0], by = constants.get(c); if (by && by !== d.name && !bound.has(c) && !can.has(by)) missing.set(by, c); }
  }
  if (missing.size) { bad++; list.push({ file: d.file, name: d.name, by: [...missing.keys()].filter((b) => !reach(b).has(d.name)), round: [...missing.keys()].filter((b) => reach(b).has(d.name)) }); if (process.argv[2] !== 'json') console.log(`${d.file}: ${d.name} speaks of ${[...missing].map(([by, c]) => `${c} (${by})`).join(', ')}`); }
}
if (process.argv[2] === 'json') console.log(JSON.stringify(list)); else console.log(bad ? `${bad} definitions do not mention what they speak of` : `order: every text speaks only of what its definition mentions (${constants.size} constants)`);
process.exit(bad ? 1 : 0);
