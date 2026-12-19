// The character set of the machine: one byte per character. 0..126 are ASCII; the rest are
// the symbols the system uses. Source files are UTF-8 on disk and bytes inside.
'use strict';
const symbols = [...'∀∃λ¬∧∨⇒⇔⊢≤≥≠→←↑↓×·…—–‘’“”•°²³ⁿ₀₁₂αβγδεπστφψωΣΠ∈∉⊆∪∩∅ℕ∞√±÷⟨⟩⟦⟧▸▾◦✓✗é⊕≡∘ℤ𝔹↺↻⟲◆◇○●□■△▽§†½¼θμρΩΔ∂∫≈⊥⊤½'];
export const CODEPAGE = [];
symbols.forEach((c) => { if (!CODEPAGE.includes(c)) CODEPAGE.push(c); });
const toByte = new Map(CODEPAGE.map((c, i) => [c, 128 + i]));

export function encode(text) {
  let out = '';
  for (const c of text) {
    const k = c.codePointAt(0);
    if (k < 127) out += c;
    else if (toByte.has(c)) out += String.fromCharCode(toByte.get(c));
    else throw new Error(`character ${c} (U+${k.toString(16)}) is not in the code page`);
  }
  return out;
}
export const decode = (bytes) => [...bytes].map((c) => { const k = typeof c === 'number' ? c : c.charCodeAt(0); return k < 128 ? String.fromCharCode(k) : CODEPAGE[k - 128] || '?'; }).join('');
