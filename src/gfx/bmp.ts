export function readBmp(bytes: Uint8Array) {
  const buf = Buffer.from(bytes);
  const off = buf.readUInt32LE(10), w = buf.readInt32LE(18), hRaw = buf.readInt32LE(22), bpp = buf.readUInt16LE(28), comp = buf.readUInt32LE(30);
  if (bpp !== 16 && !(bpp === 8 && comp === 0)) throw new Error(`readBmp reads the watch's 8-bit and 16-bit screenshots, not ${bpp}-bit`);
  const h = Math.abs(hRaw), stride = Math.ceil((w * bpp) / 32) * 4;
  const palette = 14 + buf.readUInt32LE(14);
  let rm = 0xf800, gm = 0x07e0, bm = 0x001f;
  if (comp === 3) { rm = buf.readUInt32LE(54); gm = buf.readUInt32LE(58); bm = buf.readUInt32LE(62); }
  const ch = (v: number, m: number) => { const sh = Math.log2(m & -m); const max = m >>> sh; return Math.round((((v & m) >>> sh) * 255) / max); };
  const px = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = hRaw > 0 ? h - 1 - y : y;
    for (let x = 0; x < w; x++) {
      if (bpp === 8) {
        px[y * w + x] = buf.readUInt32LE(palette + buf[off + row * stride + x]! * 4) & 0xffffff;
        continue;
      }
      const v = buf.readUInt16LE(off + row * stride + x * 2);
      px[y * w + x] = (ch(v, rm) << 16) | (ch(v, gm) << 8) | ch(v, bm);
    }
  }
  return { w, h, bpp, comp, px };
}
