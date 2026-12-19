// Write the machine's picture as a PNG file.
import { deflateSync, crc32 } from 'node:zlib';
import { writeFileSync } from 'node:fs';
export function savePicture(m, file, w = m.M[70], h = m.M[71]) {
  const raw = Buffer.alloc((w * 4 + 1) * h), src = m.bytes;
  for (let y = 0; y < h; y++) Buffer.from(src.buffer, src.byteOffset + (0xE00000 + y * w) * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  const chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4); d.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6;
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
