// Saves the ground as the surveyor sees it: lines east-west blue, north-south green, stones white.
import { deflateSync, crc32 } from 'node:zlib';
import { writeFileSync } from 'node:fs';
export function groundPicture(m, file, x0 = 0, y0 = 0, w = 1800, h = 1800, k = 1) {
  const raw = Buffer.alloc((w * k * 3 + 1) * h * k);
  for (let y = 0; y < h * k; y++) for (let x = 0; x < w * k; x++) {
    const v = m.M[m.M[42] + (y0 + (y / k | 0)) * 1800 + x0 + (x / k | 0)], o = y * (w * k * 3 + 1) + 1 + x * 3;
    if (v & 4) raw.fill(230, o, o + 3); else { raw[o] = 14 + ((v & 3) === 3 ? 120 : 0); raw[o + 1] = 17 + (v & 2 ? 120 : 0); raw[o + 2] = 22 + (v & 1 ? 150 : 0); }
  }
  const chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4); d.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w * k, 0); head.writeUInt32BE(h * k, 4); head[8] = 8; head[9] = 2;
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
