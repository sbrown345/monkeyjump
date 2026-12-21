import { Resvg } from "@resvg/resvg-js";
import { mkdirSync, writeFileSync } from "node:fs";

const root = import.meta.dir + "/resources/drawables";
mkdirSync(root, { recursive: true });
const resources: string[] = [];
function save(name: string, w: number, h: number, body: string, size = w) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
  writeFileSync(`${root}/${name}.png`, new Resvg(svg, { fitTo: { mode: "width", value: size } }).render().asPng());
  const palette = name.startsWith("Bay") || name.startsWith("Turn") || name.startsWith("Slope");
  const format = name === "Canopy" ? 'packingFormat="png"' : `automaticPalette="${palette}"`;
  resources.push(`    <bitmap id="${name}" filename="${name}.png" ${format}/>`);
}

const { sin, cos, PI, hypot, abs } = Math;
const tau = 2 * PI;
let seed = 1;
function rand() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const pick = (colors: string[]) => colors[Math.floor(rand() * colors.length)]!;
const paint = (color: string) => (color.startsWith("url") ? color : "#" + color);
const ellipse = (x: number, y: number, rx: number, ry: number, c: string) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${paint(c)}"/>`;
const path = (d: string, c: string) => `<path d="${d}" fill="${paint(c)}"/>`;
const group = (transform: string, body: string) => `<g transform="${transform}">${body}</g>`;
const place = (x: number, y: number, s: number, body: string) => group(`translate(${x} ${y}) scale(${s})`, body);
const gradient = (id: string, a: string, b: string) =>
  `<linearGradient id="${id}" x2="0" y2="1"><stop stop-color="#${a}"/><stop offset="1" stop-color="#${b}"/></linearGradient>`;
const rect = (x: number, y: number, w: number, h: number, c: string) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${paint(c)}"/>`;

function orangeTree() {
  let tree =
    path("M40 132 Q51 112 41 83 L21 66 L28 66 L43 76 L49 47 L55 79 L77 54 L80 59 Q51 86 54 99 L60 132Z", "603844") +
    path("M46 131 L51 103 L54 128 L59 132Z M43 82 L39 74 L47 80 L50 60 L50 91Z", "b86a39");
  for (const [x, y, r] of [
    [49, 56, 38],
    [26, 60, 25],
    [75, 56, 24],
    [33, 38, 27],
    [65, 38, 28],
    [49, 26, 25],
  ] as const) {
    tree +=
      ellipse(x, y, r, r, "145355") +
      ellipse(x - 2, y - 5, r - 2, r - 3, "188258") +
      ellipse(x - 5, y - 10, r * 0.74, r * 0.58, "58ad38");
    for (let i = 0; i < 70; i++) {
      const t = rand() * tau,
        d = Math.sqrt(rand()) * (r - 3),
        dx = d * cos(t),
        dy = d * sin(t);
      tree += ellipse(
        x + dx,
        y + dy,
        2 + rand() * 3,
        2 + rand() * 2,
        dy + dx * 0.4 < -r * 0.4
          ? pick(["a6d730", "d4e945", "75c332"])
          : dy + dx * 0.3 < r * 0.25
            ? pick(["58b633", "249841", "82bf20"])
            : pick(["0a604b", "11754c", "1a8751"]),
      );
    }
  }
  for (const [x, y] of [
    [18, 48],
    [30, 72],
    [43, 55],
    [67, 64],
    [84, 45],
    [48, 21],
    [69, 31],
    [25, 32],
    [56, 78],
  ] as const) {
    tree +=
      ellipse(x, y + 2, 5, 5, "326639") +
      ellipse(x, y, 5, 5, "eb5519") +
      ellipse(x - 1, y - 1, 4, 3.7, "ffa413") +
      ellipse(x - 2, y - 2, 1.7, 1.3, "fff087");
  }
  return tree;
}

function fox(direction: number, stride: number) {
  const dir = Math.min(direction, 8 - direction);
  const cheek = dir === 2 ? 9 : dir % 2 ? 5 : 0;
  const front = dir >= 2;
  const dark = "452739",
    cream = "fff2cd",
    orange = "ed5920",
    gold = "ff9b29";
  let body = "";
  const tail = group(
    `translate(0 ${stride * 3}) rotate(${stride * 8} 50 80)`,
    path("M48 84 Q20 99 8 60 L4 45 Q15 53 26 54 Q45 57 48 84", "702e31") +
      path("M45 82 Q17 92 7 49 Q14 54 28 56 Q40 59 45 82", orange) +
      path("M8 50 Q17 53 28 56 L22 60 L26 64 L17 63 L16 71 Q10 65 8 50", cream),
  );
  if (front) body += tail;
  for (const side of [-1, 1]) {
    const foot = 50 + side * (dir === 2 ? 5 : 10) + side * (stride ? 6 : -3);
    const lift = side === (stride ? 1 : -1) ? 6 : 0;
    body +=
      ellipse(foot, 86 - lift, 7, 12, "263355") +
      ellipse(foot + cheek * 0.35, 94 - lift, 9, 5, dark) +
      ellipse(foot + cheek * 0.35, 92 - lift, 7, 3, "884133");
  }
  body += ellipse(50, 68, 20, 21, dark) + ellipse(50, 67, 18, 19, "126680") + ellipse(51, 63, 17, 14, "21b5b9");
  for (const side of [-1, 1]) {
    const x = 50 + side * 18 + (stride ? 3 : -3);
    body += ellipse(x, 69, 6, 10, dark) + ellipse(x, 65, 6, 8, orange);
  }
  if (!front)
    body +=
      path("M36 59 H62 L65 79 Q50 87 35 79Z", "773738") +
      rect(37, 60, 24, 17, "bb5729") +
      rect(38, 59, 22, 10, "f39a34") +
      rect(46, 66, 6, 6, "ffe574");
  if (!front) body += tail;
  body +=
    path("M61 51 Q83 65 92 50 L90 60 L97 63 Q74 72 57 59Z", "c82b3d") +
    ellipse(50, 54, 22, 7, "b41f3e") +
    ellipse(50, 52, 22, 6, "ff4040");
  let head = "";
  for (const s of [-1, 1]) {
    head += group(
      `translate(${50 + s * (26 - (dir === 2 ? 9 : 0))} 0) scale(${s} 1)`,
      path("M-22 22 Q-14 5 4 0 Q10 15 2 33Z", dark) +
        path("M-20 23 Q-13 10 2 3 L1 26Z", orange) +
        path("M-12 23 L0 8 L0 23Z", front ? "672a39" : "ffb12e"),
    );
  }
  head +=
    path("M20 34 Q23 12 49 12 Q77 12 80 34 L86 40 L78 41 L81 46 Q52 63 19 46 L22 41 L14 40Z", dark) +
    path("M22 34 Q25 14 49 14 Q75 14 78 34 L83 39 L75 40 L78 45 Q52 59 22 45 L25 40 L17 39Z", orange) +
    ellipse(48, 28, 24, 14, gold) +
    path("M28 27 Q34 14 58 15 L47 18 L51 21 L40 20 L43 23Z", "ffcb53");
  if (front) {
    const x = 50 + cheek * 2;
    head += path(`M21 38 Q35 38 ${x} 45 Q73 36 79 37 L75 41 L79 44 Q51 61 21 44 L25 42Z`, cream);
    for (const s of [-1, 1]) {
      const eye = x + s * 13;
      if (eye > 76) continue;
      head += ellipse(eye, 34, 3.7, 6, dark) + ellipse(eye - 1, 32, 1.4, 1.8, "ffffff");
    }
    head += ellipse(x, 44, 10, 7, cream) + ellipse(x + cheek * 0.45, 41, 5, 3.5, dark);
  }
  body += place(0, stride * 2, 1, head);
  return direction > 4 ? group("translate(100 0) scale(-1 1)", body) : body;
}
const tree = orangeTree();
save("Tree", 100, 132, tree);
save("Canopy", 100, 132, `<g opacity="0.28">${tree}</g>`);
for (let i = 0; i < 16; i++) save("Fox" + i, 100, 100, fox(i >> 1, i % 2), 80);
save("LauncherIcon", 100, 100, ellipse(50, 50, 50, 50, "177e89") + place(-15, 12, 1.3, fox(4, 0)), 60);

function horizon(angle: number) {
  let art = gradient("sky", "1662c2", "98f4ff") + rect(0, 0, 400, 108, "url(#sky)");
  for (let i = 0; i < 28; i++) {
    const x = 200 + 245 * Math.tan((i * tau) / 28 - angle),
      y = 26 + rand() * 64;
    let cloud = ellipse(x, y, 39, 3, "daf9ff");
    for (let j = 0; j < 8; j++)
      cloud += ellipse(x + rand() * 56 - 28, y - 4, 5 + rand() * 11, 4 + rand() * 9, "fffdf1");
    if (cos((i * tau) / 28 - angle) > 0) art += cloud;
  }
  for (let j = 0; j < 2; j++) {
    let d = "M0 108";
    for (let x = 0; x <= 400; x += 2) {
      const a = angle + Math.atan((x - 200) / 245);
      const h = sin(7 * a + j) + 0.5 * sin(19 * a + 5 * j) + 0.25 * cos(44 * a) + 0.11 * sin(124 * a);
      d += `L${x} ${93 + j * 7 - 11 * h}`;
    }
    art += path(d + "V108Z", j ? "5898be" : "94c4de");
  }
  art += gradient("sea", "1675ba", "42e9d3") + rect(0, 105, 400, 76, "url(#sea)");
  for (let j = 0; j < 370; j++) {
    art += ellipse(
      rand() * 400,
      106 + rand() * 55,
      rand() * 8,
      0.15 + rand() * 0.42,
      pick(["6efae4", "2ab9cf", "e3ffff"]),
    );
  }
  for (let j = 0; j < 11; j++) {
    const a = (j * tau) / 11 - angle + 0.1;
    if (cos(a) > 0)
      art += place(
        200 + 245 * Math.tan(a),
        117 + (j % 3) * 6,
        0.55 + (j % 3) * 0.22,
        path("M-12 -3 H11 L6 0 H-7Z", "91393b") +
          path("M0 -5 V-28 L-10 -5Z", "ffffdf") +
          path("M2 -6 V-22 L9 -6Z", "ff9d45"),
      );
  }
  return art;
}

function cypress(s: number) {
  return (
    rect(-0.055, -s, 0.11, s, "704338") +
    ellipse(0, -s * 0.57, s * 0.115, s * 0.47, "114e4c") +
    ellipse(-s * 0.025, -s * 0.61, s * 0.084, s * 0.42, "167454") +
    ellipse(-s * 0.05, -s * 0.66, s * 0.05, s * 0.34, "57a238")
  );
}

function facade(bell: boolean, sunny: boolean) {
  const wall = sunny ? "fff2cb" : "dbb397";
  let art =
    rect(-50, -100, 100, 100, wall) +
    rect(-50, -100, 100, 9, sunny ? "dda273" : "ae7562") +
    rect(-50, -6, 100, 6, "bb8470");
  if (bell) {
    art +=
      rect(-51, -72, 102, 5, "d48750") +
      rect(-53, -70, 106, 3, "ffeac0") +
      path("M-25 0 V-28 A25 25 0 0 1 25 -28 V0Z", "d09555") +
      path("M-19 0 V-28 A19 19 0 0 1 19 -28 V0Z", "533342") +
      path("M-14 0 V-25 A14 14 0 0 1 14 -25 V0Z", "157489") +
      ellipse(7, -14, 2.5, 2.5, "ffd055") +
      ellipse(0, -81, 8, 8, "318899");
  } else {
    for (const x of [-27, 14]) {
      for (const y of [-78, -35]) {
        art +=
          rect(x - 8, y, 34, 22, "278a92") +
          rect(x, y, 17, 23, "23374d") +
          rect(x + 7, y, 2, 23, "ffc88a") +
          rect(x - 3, y + 22, 23, 4, "bf633e");
        for (let j = 0; j < 8; j++)
          art += ellipse(
            x + rand() * 19,
            y + 20 - rand() * 4,
            3,
            3,
            pick(["ee3953", "d71f54", "ff916f", "418337"]),
          );
      }
    }
  }
  return art;
}

const hill = {
  X: 0.1,
  Z: 0.45,
  BASE: 1.9,
  TOP: 0.78,
  HEIGHT: 1.5,
  WATER_Z: -2.62,
  BEND: 0.06,
  BANK: 0.58,
  BRIDGE: 0.82,
};
const constants = Object.entries(hill).map(([name, value]) => `    const ${name} = ${value};`);
writeFileSync(import.meta.dir + "/source/Hill.mc", `module Hill {\n${constants.join("\n")}\n}\n`);

type Projection = (x: number, z: number, h: number) => { x: number; y: number; s: number };

function brook(project: Projection) {
  const { WATER_Z, BEND, BANK, BRIDGE } = hill;
  const water = (x: number) => WATER_Z + BEND * x * x;
  const ground = (x: number, z: number) => {
    const p = project(x, z, 0);
    return `${p.x} ${p.y}`;
  };
  function ribbon(width: number, color: string) {
    const xs = Array.from({ length: 111 }, (_, i) => (i - 55) * 0.12);
    const left = xs.map((x) => ground(x, water(x) - width));
    const right = xs.reverse().map((x) => ground(x, water(x) + width));
    return path("M" + left.concat(right).join("L") + "Z", color);
  }
  let art =
    ribbon(BANK + 0.12, "65952f") +
    ribbon(BANK + 0.06, "dfa451") +
    ribbon(BANK, "baffeb") +
    ribbon(BANK - 0.06, "3fddda") +
    ribbon(BANK - 0.2, "169fcc");
  seed = 891;
  for (let i = 0; i < 125; i++) {
    const x = rand() * 9 - 4.5;
    const p = project(x, water(x) + (rand() - 0.5) * BANK * 1.92, 0);
    art += ellipse(
      p.x,
      p.y,
      p.s * (0.035 + rand() * 0.13),
      0.025 * p.s,
      pick(["92f9f6", "efffff", "55ebde"]),
    );
  }
  function plank(z: number, end: number, width: number, color: string) {
    return path(
      "M" + [ground(-width, z), ground(width, z), ground(width, end), ground(-width, end)].join("L") + "Z",
      color,
    );
  }
  art += plank(WATER_Z - 0.93, WATER_Z + 0.93, BRIDGE, "714039");
  for (let i = 0; i < 9; i++) {
    const z = WATER_Z - 0.9 + i * 0.2;
    const width = BRIDGE + rand() * 0.065;
    art += plank(z, z + 0.17, width, i % 2 ? "db8746" : "e69a52") + plank(z, z + 0.045, width, "ffd580");
    for (const side of [-1, 1]) {
      const p = project((BRIDGE - 0.12) * side, z + 0.1, 0);
      art += ellipse(p.x, p.y, p.s * 0.038, p.s * 0.024, "76463d");
    }
  }
  return art;
}

function lookout(project: Projection) {
  const { X, Z, BASE, TOP, HEIGHT } = hill;
  const point = (a: number, r: number, h: number) => project(X + r * cos(a), Z + r * sin(a), h);
  const slope = (a: number, t: number) => point(a, BASE + (TOP - BASE) * t, HEIGHT * t);
  const xy = (p: ReturnType<Projection>) => `${p.x} ${p.y}`;
  function facingCamera(a: number, b: number) {
    const left = slope(a, 0), right = slope(b, 0), top = slope(a, 1);
    return (right.x - left.x) * (top.y - left.y) < (right.y - left.y) * (top.x - left.x);
  }
  let faces = "";
  seed = 362;
  for (let i = 0; i < 64; i++) {
    const a = (i * tau) / 64,
      b = ((i + 1) * tau) / 64;
    const mid = (a + b) / 2;
    const light = -cos(mid) * 0.81 - sin(mid) * 0.59;
    const grass = light > 0.76 ? "a1d63a" : light > 0.35 ? "86c432" :
      light > -0.05 ? "5cb337" : light > -0.6 ? "359943" : "258653";
    function strip(from: number, to: number, color: string) {
      const d = [slope(a, from), slope(b, from), slope(b, to), slope(a, to)].map(xy).join("L");
      return `<path d="M${d}Z" fill="#${color}" stroke="#${color}" stroke-width="1" stroke-linejoin="round"/>`;
    }
    let face =
      strip(0, 1, grass) +
      strip(0, 0.06 + rand() * 0.07, light > 0 ? "62a12d" : "207342") +
      strip(0.89 - rand() * 0.05, 1, light > 0 ? "b4df32" : "75bd31");
    for (let j = 0; j < 12; j++) {
      const p = slope(a + rand() * (b - a), rand() * 0.87 + 0.05);
      const fleck = light > 0 ? pick(["648f2b", "daee48", "bce236"]) : pick(["155e48", "97d634", "68ba3e"]);
      face += ellipse(p.x, p.y, p.s * 0.05, p.s * 0.026, fleck);
    }
    if (i % 4 === 1) {
      const p = slope(mid, 0.22 + rand() * 0.61);
      face += place(
        p.x,
        p.y,
        p.s,
        path("M0 0 Q-.13 0 -.16 -.12 L-.03 -.06 L0 -.19 L.03 -.06 L.14 -.13 Q.12 0 0 0", "267244") +
          ellipse(-0.06, -0.12, 0.072, 0.06, "ff5061") +
          ellipse(0.04, -0.18, 0.068, 0.065, "fff8d4") +
          ellipse(0.04, -0.18, 0.03, 0.03, "ffb323"),
      );
    }
    if (facingCamera(a, b)) faces += face;
  }
  for (const center of [16, 48]) {
    const angles = Array.from({ length: 9 }, (_, i) => ((center - 4 + i) * tau) / 64);
    const visible = angles.filter((a) => facingCamera(a, a + 0.001));
    if (visible.length < 2) continue;
    function step(t: number, end: number, color: string) {
      const bottom = visible.map((a) => xy(slope(a, t)));
      const top = visible.map((a) => xy(slope(a, end))).reverse();
      return path("M" + bottom.concat(top).join("L") + "Z", color);
    }
    faces += step(0, 1, "985338");
    for (let j = 0; j < 7; j++) {
      faces += step((j + 0.35) / 7, (j + 1) / 7, j % 2 ? "ffe8a6" : "ffcf76");
      faces += step((j + 0.35) / 7, (j + 0.53) / 7, "fff6c9");
    }
  }
  const disk = (r: number, color: string) =>
    path(
      "M" + Array.from({ length: 64 }, (_, i) => xy(point((i * tau) / 64, r, HEIGHT))).join("L") + "Z",
      color,
    );
  return (
    faces +
    disk(TOP, "d6ed45") +
    disk(0.61, "ffdf8c") +
    disk(0.49, "e79843") +
    path(
      "M" +
        Array.from({ length: 16 }, (_, i) => xy(point(i * tau / 16, i % 2 ? 0.19 : 0.47, HEIGHT))).join("L") + "Z",
      "fffada",
    )
  );
}

function meadow() {
  seed = 521;
  let art = rect(0, 0, 640, 640, "84c639");
  const project = (x: number, z: number) => ({ x: 320 + 32 * x, y: 320 - 32 * z, s: 32 });
  function ground(x: number, z: number, w: number, h: number, c: string) {
    const p = project(x, z);
    art += ellipse(p.x, p.y, w * p.s, h * p.s, c);
  }
  for (let i = 0; i < 1350; i++) {
    const x = rand() * 14 - 7,
      z = rand() * 14 - 7;
    if (hypot(x, z) < 7.5)
      ground(x, z, rand() * 0.39, rand() * 0.29, pick(["93c939", "7bc446", "aad739", "87c735"]));
  }
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < 75; i++) {
      const d = i * 0.09,
        a = (j * tau) / 3;
      ground(d * sin(a) + 0.29 * sin(d * 1.4), d * cos(a), 0.83, 0.83, "f2be6a");
    }
  }
  for (let i = 0; i < 3400; i++) {
    const x = rand() * 13 - 6.5,
      z = rand() * 13 - 6.5;
    if (hypot(x, z) > 6.5) continue;
    const trail = [0, tau / 3, (2 * tau) / 3].some((a) => {
      const d = x * sin(a) + z * cos(a);
      return d > 0 && abs((x - 0.29 * sin(d * 1.4)) * cos(a) - z * sin(a)) < 0.83;
    });
    if (trail) ground(x, z, 0.04 + rand() * 0.12, rand() * 0.11, pick(["ffdb8e", "ffe59d", "dca553"]));
    else {
      ground(x, z, 0.025 + rand() * 0.065, 0.05, pick(["488e37", "b8e33b", "d3ed4d"]));
      if (i % 9 === 0) {
        const p = project(x, z);
        art += ellipse(
          p.x,
          p.y - 0.055 * p.s,
          0.052 * p.s,
          0.06 * p.s,
          pick(["ffffdc", "ffd92a", "ff7353", "fff7ed"]),
        );
      }
    }
  }
  for (const [x, z] of [
    [-1.85, 0.35],
    [2.35, 1.55],
  ] as const) {
    ground(x, z, 1.06, 0.87, "579335");
    ground(x, z, 0.66, 0.53, "41823c");
  }
  art += brook(project);
  return art;
}

function hillView(angle: number) {
  return lookout((x, z, h) => {
    const dx = x - hill.X, dz = z - hill.Z;
    const scale = 224 / (7 + dx * sin(angle) + dz * cos(angle));
    return { x: 68 + scale * (dx * cos(angle) - dz * sin(angle)), y: scale * (3.3 - h) - 48, s: scale };
  });
}

function village(angle: number) {
  seed = 712;
  let art = horizon(angle);
  const layers: { depth: number; art: string }[] = [];
  const project = (x: number, z: number, h = 0) => {
    const d = 9 + x * sin(angle) + z * cos(angle);
    const s = 245 / d;
    return { x: 200 + s * (x * cos(angle) - z * sin(angle)), y: 100 + s * (3.3 - h), s, d };
  };
  function billboard(x: number, z: number, body: string) {
    const p = project(x, z);
    if (p.d > 9 && p.x > -90 && p.x < 490) layers.push({ depth: p.d, art: place(p.x, p.y, p.s, body) });
  }
  function house(x: number, z: number, width: number, height: number, rotation: number, bell = false) {
    const center = project(x, z);
    if (center.d < 9 || center.x < -130 || center.x > 530) return;
    const r = width / Math.sqrt(2);
    const corners = Array.from({ length: 4 }, (_, i) => {
      const a = rotation + PI * 1.25 - (i * PI) / 2;
      return project(x + r * cos(a), z + r * sin(a));
    });
    let body = "";
    const roof = [];
    const top = project(x, z, height + width * 0.38);
    for (let i = 0; i < 4; i++) {
      const p = corners[i]!,
        q = corners[(i + 1) % 4]!;
      if (p.x >= q.x) continue;
      const y = p.y - height * p.s,
        y2 = q.y - height * q.s;
      const sy = (height * (p.s + q.s)) / 200;
      body +=
        group(
          `matrix(${(q.x - p.x) / 100} ${(q.y - p.y) / 100} 0 ${sy} ${(p.x + q.x) / 2} ${(p.y + q.y) / 2})`,
          facade(bell, i % 2 === 0),
        ) + path(`M${p.x - 1} ${y - 1} L${q.x + 1} ${y2 - 1} v${sy * 9} L${p.x - 1} ${y + sy * 8}Z`, "9a4430");
      roof.push(path(`M${p.x - 2} ${y} L${top.x} ${top.y} L${q.x + 2} ${y2}Z`, i % 2 ? "c74229" : "f36c34"));
    }
    body += roof.join("");
    if (bell) {
      body += place(
        center.x,
        center.y - height * center.s,
        center.s,
        rect(-0.72, -1.82, 1.44, 1.82, "ffeaad") +
          rect(0.43, -1.8, 0.29, 1.8, "d99b70") +
          path("M-.43 -.24 V-1.04 A.43 .43 0 0 1 .43 -1.04 V-.24Z", "393049") +
          rect(-0.04, -1.49, 0.08, 0.39, "b8783a") +
          ellipse(0, -0.49, 0.12, 0.12, "e88a19") +
          path("M-.33 -.56 Q-.23 -.64 -.23 -.94 A.23 .23 0 0 1 .23 -.94 Q.23 -.64 .33 -.56Z", "ffb118") +
          ellipse(-0.12, -0.88, 0.065, 0.15, "fff7a0") +
          rect(-0.84, -1.9, 1.68, 0.2, "ffbc55") +
          path("M-.77 -1.9 A.77 1 0 0 1 .77 -1.9Z", "1466aa") +
          path("M-.74 -1.9 Q-.64 -2.87 0 -2.9 Q.31 -2.7 .27 -1.9Z", "28bcdb") +
          rect(-0.036, -3.8, 0.072, 0.94, "65343a") +
          path("M.04 -3.8 L1 -3.7 L.71 -3.49 L1 -3.28 L.04 -3.37Z", "ef2840") +
          ellipse(0, -2.9, 0.105, 0.105, "ffd733"),
      );
    }
    layers.push({ depth: center.d, art: body });
  }
  art += gradient("meadow", "b7df38", "47a537") + rect(0, 149, 400, 30, "url(#meadow)");
  for (let j = 0; j < 130; j++) {
    const x = j * 3.2;
    art += rect(x, 146, 3.3, 4, "db9764") + rect(x, 145, 3.1, 1.5, "ffedb8");
  }
  house(0.19, 6.55, 2.45, 2.95, 0.2, true);
  for (const a of [-0.91, -0.55, 0.5, 0.95, 2.3, 2.68, 3.04, 4.38, 4.86]) {
    seed = 1000 + Math.round(a * 100);
    house(7 * sin(a), 7 * cos(a), 2.4, 1.95 + rand() * 1.15, -a + 0.17);
  }
  seed = 341;
  for (let i = 0; i < 38; i++) {
    const a = i * 2.4;
    if (abs(sin(a)) > 0.23 && cos(i * 7.1) > 0.08)
      billboard(5.35 * sin(a), 5.35 * cos(a), cypress(1.8 + rand() * 2.6));
  }
  for (let i = 0; i < 118; i++) {
    const a = (i * tau) / 118;
    if (cos(3 * a) > 0.958) continue;
    const r = 4.65 + rand() * 0.36,
      h = 0.23 + rand() * 0.35;
    let shrub =
      ellipse(0, -h * 0.44, 0.37, h * 0.63, "267447") + ellipse(-0.05, -h * 0.66, 0.29, h * 0.53, "68ae31");
    for (let j = 0; j < 10; j++)
      shrub += ellipse(
        rand() * 0.5 - 0.25,
        -h * (0.48 + rand() * 0.53),
        0.05,
        0.054,
        pick(["c8df40", "fff0a3", "ff4960", "ff8a48"]),
      );
    billboard(r * sin(a), r * cos(a), shrub);
  }
  return (
    art +
    layers
      .sort((a, b) => b.depth - a.depth)
      .map((l) => l.art)
      .join("")
  );
}
save("Ground", 640, 640, meadow());
const stops = 24;
const steps = 6;
const turnStride = 2;
const turns = Array.from({ length: stops * steps / turnStride }, (_, i) => "Turn" + (i * turnStride));
for (let i = 0; i < stops; i++) save("Bay" + i, 400, 176, village((i * tau) / stops));
for (const [i, name] of turns.entries()) save(name, 400, 176, village((i * tau) / turns.length), 184);
const hills = Array.from({ length: 72 }, (_, i) => "Slope" + i);
for (const [i, name] of hills.entries()) save(name, 136, 104, hillView((i * tau) / hills.length), 108);

function ids(names: string[]) {
  const rows = [];
  for (let i = 0; i < names.length; i += 4) {
    rows.push(names.slice(i, i + 4).map((name) => "Rez.Drawables." + name).join(", "));
  }
  return rows.join(",\n        ");
}
writeFileSync(
  import.meta.dir + "/source/TurnArt.mc",
  `import Toybox.Lang;

module TurnArt {
    const STEPS = ${steps};
    const STRIDE = ${turnStride};
    var ids as Array<ResourceId> = [
        ${ids(turns)}
    ] as Array<ResourceId>;
    var hills as Array<ResourceId> = [
        ${ids(hills)}
    ] as Array<ResourceId>;
}
`,
);
writeFileSync(root + "/drawables.xml", `<drawables>\n${resources.join("\n")}\n</drawables>\n`);
