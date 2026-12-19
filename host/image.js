// Memory images. Pages of 1024 words that are entirely zero are left out.
//   word 0: number of pages; then for each page its number and its 1024 words.
// The whole is deflated and written as base64 text.
'use strict';
const PAGE = 1024;

export function packPages(M, skip = () => false) {
  const keep = [];
  for (let p = 0; p < M.length / PAGE; p++) { if (skip(p)) continue; for (let i = p * PAGE, e = i + PAGE; i < e; i++) if (M[i] !== 0) { keep.push(p); break; } }
  const out = new Int32Array(1 + keep.length * (PAGE + 1));
  out[0] = keep.length;
  keep.forEach((p, k) => { const o = 1 + k * (PAGE + 1); out[o] = p; out.set(M.subarray(p * PAGE, (p + 1) * PAGE), o + 1); });
  return new Uint8Array(out.buffer);
}

export function unpackPages(bytes, M) {
  const w = new Int32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength >> 2);
  for (let k = 0; k < w[0]; k++) { const o = 1 + k * (PAGE + 1); M.set(w.subarray(o + 1, o + 1 + PAGE), w[o] * PAGE); }
}

async function pipe(bytes, stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()); }
export const deflate = (bytes) => pipe(bytes, new CompressionStream('deflate-raw'));
export const inflate = (bytes) => pipe(bytes, new DecompressionStream('deflate-raw'));

export function toBase64(bytes) {
  let s = ''; const B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', parts = [];
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2];
    s += B[a >> 2] + B[((a & 3) << 4) | (b >> 4)] + (i + 1 < bytes.length ? B[((b & 15) << 2) | (c >> 6)] : '=') + (i + 2 < bytes.length ? B[c & 63] : '=');
    if (s.length >= 120) { parts.push(s); s = ''; }
  }
  if (s) parts.push(s);
  return parts.join('\n');
}
export function fromBase64(text) { const b = atob(text.replace(/\s+/g, '')), out = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i); return out; }
