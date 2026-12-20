import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { encodePNG } from "../gfx/canvas.ts";
import type { Profile } from "../sim/profile.ts";

export const RAMPS = [
  ["Fill", null],
  ["Native", "Packed"],
  ["PNG RGB", "RGB"],
  ["PNG RGBA", "RGBA"],
  ["Partial", "RGBA", "PARTIAL"],
  ["Full", "RGBA", "FULL"],
  ["Palette off", "Plain"],
  ["Palette FS", "Floyd"],
  ["Ordered", "Ordered"],
  ["Fade", "Fade"],
  ["Fade partial", "Fade", "PARTIAL"],
  ["Fade full", "Fade", "FULL"],
] as const;

export function rampLayout(w: number, h: number) {
  const side = Math.min(w, h);
  const width = Math.min(256, 8 * Math.floor(0.075 * side));
  const half = Math.max(3, Math.floor(side / 50));
  const step = half * 2 + 2;
  const left = Math.floor((w - width) / 2);
  const top = Math.floor((h - RAMPS.length * step) / 2);
  const marker = Array.from("10110100011", (bit, i) => ({
    x: Math.floor(w / 2) + 4 * (i - 5) - 2,
    y: top - 8,
    white: bit === "1",
  }));
  return { width, half, step, left, top, marker };
}

const order = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const grey = (n: number) => n * 0x010101;
const night = (t: number) => ((10 + Math.round(t * 45)) << 16) | ((20 + Math.round(t * 55)) << 8) | (53 + Math.round(t * 59));

export function writeRamps(dir: string, profile: Pick<Profile, "width" | "height" | "channelBits">): string {
  const { width, half } = rampLayout(profile.width, profile.height);
  const px = new Uint32Array(width * half * 2);
  const dither = new Uint32Array(px.length);
  const fade = new Uint32Array(px.length);
  for (let i = 0; i < px.length; i++) {
    const x = i % width, y = Math.floor(i / width);
    const t = x / (width - 1), v = Math.round(t * 255);
    const color = y < half ? grey(v) : night(t);
    px[i] = 0xff000000 | color;
    fade[i] = (v << 24) | 0xffffff;
    const threshold = (order[(x % 4) + (y % 4) * 4]! + 0.5) / order.length;
    dither[i] = profile.channelBits.reduce((rgb, bits, channel) => {
      const max = (1 << bits) - 1;
      const input = (color >>> (16 - 8 * channel)) & 255;
      return (rgb << 8) | Math.round(Math.floor(input * max / 255 + threshold) * 255 / max);
    }, 255);
  }
  for (const [name, pixels, alpha] of [["RGB", px, false], ["RGBA", px, true], ["Fade", fade, true], ["Ordered", dither, true]] as const) {
    writeFileSync(join(dir, `ramp${name}.png`), encodePNG(width, half * 2, pixels, alpha));
  }
  const palette = Array.from({ length: 16 }, (_, i) => [grey(i * 17), night(i / 15)]).flat()
    .map((rgb) => `<color>${rgb.toString(16).padStart(6, "0")}</color>`).join("");
  return `<bitmap id="RampPacked" filename="rampRGB.png" automaticPalette="false" dithering="none"/>
        ${["RGB", "RGBA", "Fade", "Ordered"].map((name) =>
    `<bitmap id="Ramp${name}" filename="ramp${name}.png" packingFormat="png" automaticPalette="false" dithering="none"/>`).join("\n        ")}
        <bitmap id="RampPlain" filename="rampRGB.png" dithering="none"><palette>${palette}</palette></bitmap>
        <bitmap id="RampFloyd" filename="rampRGB.png" dithering="floyd_steinberg"><palette>${palette}</palette></bitmap>`;
}

export function rampSource(w: number, h: number, page: number) {
  const { width, half, left, top, step, marker } = rampLayout(w, h);
  const last = width - 1, mid = Math.floor(last / 2);
  const centre = Math.floor(w / 2);
  return `    function rampBuffer(dc, y, src, mode) {
        var b = Graphics.createBufferedBitmap({:width=>${width}, :height=>${half * 2}, :alphaBlending=>mode}).get();
        var d = b.getDc();
        d.setColor(Graphics.COLOR_TRANSPARENT, Graphics.COLOR_TRANSPARENT);
        d.clear();
        d.drawBitmap(0, 0, src);
        dc.drawBitmap(${left}, y, b);
    }
    function rampPage(dc) {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        dc.drawText(${centre}, ${top - Math.floor(h * 0.13)}, Graphics.FONT_XTINY, "${page} / Dither", Graphics.TEXT_JUSTIFY_CENTER);
        ${marker.filter((m) => m.white).map((m) => `dc.fillRectangle(${m.x}, ${m.y}, 4, 4);`).join("\n        ")}
        for (var x = 0; x < ${width}; x++) {
            dc.setColor(((255 * x + ${mid}) / ${last}) * 0x010101, -1);
            dc.fillRectangle(${left} + x, ${top}, 1, ${half});
            var r = 10 + (45 * x + ${mid}) / ${last};
            var g = 20 + (55 * x + ${mid}) / ${last};
            var b = 53 + (59 * x + ${mid}) / ${last};
            dc.setColor((r << 16) | (g << 8) | b, -1);
            dc.fillRectangle(${left} + x, ${top + half}, 1, ${half});
        }
        ${RAMPS.slice(1).map(([, id, mode], i) => {
    const y = top + (i + 1) * step;
    const src = `WatchUi.loadResource(Rez.Drawables.Ramp${id})`;
    if (!mode) return `dc.drawBitmap(${left}, ${y}, ${src});`;
    return `try { rampBuffer(dc, ${y}, ${src}, Graphics.ALPHA_BLENDING_${mode}); }
        catch (e) { System.println("#I ramp ${i + 2} " + e.getErrorMessage()); }`;
  }).join("\n        ")}
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.drawText(${centre}, ${top + RAMPS.length * step + 4}, Graphics.FONT_XTINY, "Save screenshot", Graphics.TEXT_JUSTIFY_CENTER);
    }`;
}
