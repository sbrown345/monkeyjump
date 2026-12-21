import { type Vec, min, max, pack, exp } from "./model";

export function sprites() {
  const assets = new Map<string, [number, number, Uint32Array]>();
  const glows: [string, Vec][] = [
    ["Ember", [255, 99, 18]],
    ["Aurora", [28, 141, 255]],
    ["Rose", [255, 33, 70]],
    ["Shade", [9, 4, 28]],
  ];
  for (const [name, [r, g, b]] of glows) {
    const px = new Uint32Array(48 * 48);
    for (let i = 0; i < px.length; i++) {
      const d = (((i % 48) - 23.5) ** 2 + (Math.floor(i / 48) - 23.5) ** 2) / 576;
      const alpha = name === "Shade" ? max(0, 1 - d) ** 2 * 155 : min(178, 95 * exp(-5 * d) + 81 * exp(-41 * d));
      const core = name === "Shade" ? 0 : exp(-35 * d);
      px[i] = (alpha << 24) | pack(r + core * 130, g + core * 128, b + core * 96);
    }
    assets.set(name, [48, 48, px]);
  }
  const rim = new Uint32Array(25 * 25);
  for (let i = 0; i < rim.length; i++) {
    const x = (i % 25) - 12, y = Math.floor(i / 25) - 12;
    const r = Math.hypot(x, y);
    const shine = exp(-((x + 4) ** 2 + (y + 6) ** 2) / 4);
    const edge = exp(-((r - 9) ** 2) / 1.5) * (0.45 + 0.04 * (x + y));
    const shadow = exp(-((r - 10.5) ** 2) / 2);
    const alpha = min(1, max(0, shine + edge + shadow * 0.72));
    rim[i] = ((alpha * 255) << 24) | (shine > 0.15 ? 0xffffff : edge > shadow ? 0xbcecff : 0x061338);
  }
  assets.set("Droplet", [25, 25, rim]);
  const prism = new Uint32Array(144 * 32);
  for (let i = 0; i < prism.length; i++) {
    const x = (i % 144) - 71.5, y = Math.floor(i / 144);
    const depth = 233 - Math.hypot(x, 233 - y);
    const glint = exp(-((depth - 4) ** 2) / 3 - (x * x) / 330);
    const halo = exp(-((depth - 5) ** 2) / 75 - (x * x) / 1200);
    const band = (k: number) => exp(-((depth - 4 - k * 2) ** 2) / 5 - ((x - k * 12) ** 2) / 1120);
    const a = max(band(-1), band(0), band(1)) * .7 + .25 * halo + glint;
    const c = (k: number) => (255 * (glint + .22 * halo + .78 * band(k))) / max(.01, a);
    prism[i] = (min(235, 255 * a) << 24) | pack(c(-1), c(0), c(1));
  }
  assets.set("Prism", [144, 32, prism]);
  return assets;
}
