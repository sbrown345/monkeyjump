import { openGuide } from "./guide-player.ts";

const $ = (id) => document.getElementById(id);
const map = $("map"),
  all = $("all"),
  view = $("view");
const m = map.getContext("2d"),
  ctx = view.getContext("2d");
const image = ctx.createImageData(view.width, view.height);
const rgba = new Uint32Array(image.data.buffer);
function display(context, pixels) {
  for (let i = 0; i < pixels.length; i++) {
    const color = pixels[i];
    rgba[i] = 0xff000000 | ((color & 255) << 16) | (color & 0xff00) | ((color >>> 16) & 255);
  }
  context.putImageData(image, 0, 0);
}
const draw = openGuide($("mj-app").text, (layer, pixels) => display($(layer).getContext("2d"), pixels));
const stops = 24,
  stepsPerStop = 6,
  revolution = stops * stepsPerStop;
const wrap = (step) => ((step % revolution) + revolution) % revolution;
const tau = Math.PI * 2,
  trees = [
    [-1.85, 0.35],
    [2.35, 1.55],
  ],
  clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
let x = 0,
  z = -2.65,
  step = 0,
  heading = 0,
  stride = 0,
  ready = false,
  move = 0,
  spin = 0,
  remaining = 0;
const art = {},
  assets = JSON.parse($("assets").text);
function section(cx, cz) {
  const g = $("section").getContext("2d"),
    dist = Math.hypot(x - cx, z - cz),
    dx = (x - cx) / dist,
    dz = (z - cz) / dist;
  const ground = (t) => 1.5 * clamp((1.9 - Math.hypot(cx + t * dx - 0.1, cz + t * dz - 0.45)) / 1.12, 0, 1);
  const base = ground(dist),
    u = (t) => 70 + 49 * t,
    v = (h) => 162 - 39 * h,
    fx = u(dist),
    feet = v(base);
  g.setTransform(2, 0, 0, 2, 0, 0);
  g.fillStyle = "#142b39";
  g.fillRect(0, 0, 720, 192);
  function line(x, y, X, Y, color, width = 1, dash = []) {
    g.setLineDash(dash);
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(X, Y);
    g.stroke();
    g.setLineDash([]);
  }
  for (let i = 0; i < 4; i++) line(0, v(i), 720, v(i), "#ffffff12");
  for (let i = 0; i < 14; i++) line(u(i), 0, u(i), 192, "#ffffff0a");
  const earth = g.createLinearGradient(0, 100, 0, 192);
  earth.addColorStop(0, "#669f3a");
  earth.addColorStop(1, "#294c37");
  g.beginPath();
  g.moveTo(0, 192);
  for (let i = 0; i <= 720; i++) g.lineTo(i, v(ground((i - 70) / 49)));
  g.lineTo(720, 192);
  g.fillStyle = earth;
  g.fill();
  g.strokeStyle = "#c4e773";
  g.lineWidth = 3;
  g.stroke();
  const eye = v(3.3);
  let block = dist;
  for (let i = 1; i < 600; i++) {
    const t = (i * dist) / 600;
    if (ground(t) > 3.3 + ((base - 3.3) * t) / dist + 0.001) {
      block = t;
      break;
    }
  }
  const by = eye + ((feet - eye) * block) / dist;
  g.fillStyle = "#6be3ff18";
  g.beginPath();
  g.moveTo(70, eye);
  g.lineTo(fx, feet - 43);
  g.lineTo(fx, feet);
  g.fill();
  line(70, eye, fx, feet - 43, "#72dfffc2", 1.6);
  line(70, eye, u(block), by, "#72dfff", 2.2);
  if (block < dist) {
    line(u(block), by, fx, feet, "#ffbd83", 2.5, [6, 5]);
    g.fillStyle = "#ffd19a";
    g.beginPath();
    g.arc(u(block), by, 5, 0, tau);
    g.fill();
  }
  line(70, eye + 20, 70, 162, "#a2c2d1", 1.5, [4, 4]);
  line(62, 162, 78, 162, "#c7d9e2", 2);
  g.fillStyle = "#68e3ff";
  g.beginPath();
  g.roundRect(46, eye - 12, 29, 24, 4);
  g.fill();
  g.beginPath();
  g.moveTo(78, eye - 6);
  g.lineTo(91, eye - 13);
  g.lineTo(91, eye + 13);
  g.lineTo(78, eye + 6);
  g.fill();
  g.fillStyle = "#bceefe";
  g.textBaseline = "middle";
  g.font = "600 17px system-ui";
  g.fillText("3.3", 31, 105);
  g.drawImage(art.Fox12, fx - 22, feet - 43, 44, 44);
  $("clearance").textContent =
    block < dist
      ? "The hill blocks the view of the fox’s feet. The dashed part of the line is hidden."
      : base > 1.49
        ? "The fox is on the summit. The camera stays at the same height."
        : "The blue lines run from the camera to the fox’s ears and feet. Choose Far side to see the hill get in the way.";
}

let pending = false;
function paint() {
  if (!ready || pending) return;
  pending = true;
  requestAnimationFrame(render);
}
function render() {
  pending = false;
  const a = (step * tau) / revolution,
    s = Math.sin(a),
    c = Math.cos(a),
    px = 0.8 * x,
    pz = 0.8 * z,
    cx = px - 7.2 * s,
    cz = pz - 7.2 * c;
  overhead(px, pz, cx, cz, a);
  section(cx, cz);
  const angle = (step * 360) / revolution;
  $("angle").textContent =
    ["North", "NE", "East", "SE", "South", "SW", "West", "NW"][Math.round(angle / 45) % 8] + " · " + angle + "°";
  document
    .querySelectorAll("[data-z]")
    .forEach((b) => b.setAttribute("aria-pressed", Math.abs(x) < 0.001 && Math.abs(z - Number(b.dataset.z)) < 0.001));
  display(ctx, draw({ x, z, heading, stride, step }));
}
const X = (v) => 240 + 20 * v,
  Y = (v) => 240 - 20 * v;
function overhead(px, pz, cx, cz, a) {
  const ox = X(px),
    oy = Y(pz),
    bx = X(cx),
    by = Y(cz),
    gold = "#ffdb7d",
    blue = "#68e3ff";
  m.setTransform(2, 0, 0, 2, 0, 0);
  function circle(x, y, r, fill, stroke, width = 1.5) {
    m.beginPath();
    m.arc(x, y, r, 0, tau);
    if (fill) {
      m.fillStyle = fill;
      m.fill();
    }
    if (stroke) {
      m.lineWidth = width;
      m.strokeStyle = stroke;
      m.stroke();
    }
  }
  function line(x, y, u, v, color, width = 1) {
    m.beginPath();
    m.moveTo(x, y);
    m.lineTo(u, v);
    m.strokeStyle = color;
    m.lineWidth = width;
    m.stroke();
  }
  const bg = m.createRadialGradient(240, 240, 30, 240, 240, 320);
  bg.addColorStop(0, "#203e4b");
  bg.addColorStop(1, "#102430");
  m.fillStyle = bg;
  m.fillRect(0, 0, 480, 480);
  for (let i = 0; i < 480; i += 40) {
    line(i, 0, i, 480, "#ffffff0e");
    line(0, i, 480, i, "#ffffff0e");
  }
  m.textAlign = "center";
  m.textBaseline = "middle";
  m.fillStyle = "#b3cbd6";
  m.font = "bold 16px system-ui";
  m.fillText("N", 29, 49);
  m.beginPath();
  m.moveTo(29, 13);
  m.lineTo(37, 36);
  m.lineTo(29, 32);
  m.lineTo(21, 36);
  m.fill();
  if (all.checked) {
    m.beginPath();
    m.arc(240, 240, 211.2, 0, tau);
    m.moveTo(316.8, 240);
    m.arc(240, 240, 76.8, 0, tau);
    m.fillStyle = "#35c5e339";
    m.fill("evenodd");
    circle(240, 240, 211.2, null, "#65cde7aa", 1.5);
  }
  m.save();
  m.translate(bx, by);
  m.rotate(a);
  const cone = m.createLinearGradient(0, 0, 0, -270);
  cone.addColorStop(0, "#55ddff8c");
  cone.addColorStop(1, "#55ddff09");
  m.fillStyle = cone;
  m.beginPath();
  m.moveTo(0, 0);
  m.lineTo(-129, -271);
  m.lineTo(129, -271);
  m.fill();
  m.restore();
  circle(240, 240, 86, "#0c242d", "#e3f9bd", 2);
  m.save();
  m.beginPath();
  m.arc(240, 240, 84, 0, tau);
  m.clip();
  m.drawImage(art.Ground, 40, 40, 400, 400);
  const hx = X(0.1),
    hy = Y(0.45);
  const grad = m.createRadialGradient(hx - 6, hy - 8, 14, hx, hy, 39);
  grad.addColorStop(0, "#e0ed61");
  grad.addColorStop(0.65, "#87c230");
  grad.addColorStop(1, "#518e23");
  circle(hx, hy, 38, grad, "#32612688");
  for (let d of [-1, 1])
    for (let i = 0; i < 6; i++) {
      m.fillStyle = "#f9db96";
      m.fillRect(hx - 7 - i, hy + d * (14 + i * 3.6) - 1.6, 14 + 2 * i, 3.5);
      m.fillStyle = "#a85d39";
      m.fillRect(hx - 7 - i, hy + d * (14 + i * 3.6) + 0.9, 14 + 2 * i, 1.1);
    }
  circle(hx, hy, 15.6, "#ffd785", "#fef4a8", 2);
  circle(hx, hy, 9, "#fff1a5", "#ecab53", 2);
  for (const [tx, tz] of trees) m.drawImage(art.Tree, 0, 0, 100, 95, X(tx) - 20, Y(tz) - 20, 40, 38);
  m.restore();
  if (all.checked) {
    m.setLineDash([4, 4]);
    circle(240, 240, 76.8, null, "#65f1ff", 2);
    m.setLineDash([]);
  }
  m.save();
  m.translate(bx, by);
  m.rotate(a);
  for (let j of [-1, 1]) line(0, 0, j * 129, -271, "#b2f4ffbe", 1.8);
  m.setLineDash([5, 5]);
  line(0, 0, 0, -144, "#f0ffffce", 2);
  m.restore();
  circle(ox, oy, 144, null, "#f3c86b", 2);
  for (let i = 0; i < stops; i++)
    circle(
      ox - 144 * Math.sin((i * tau) / stops),
      oy + 144 * Math.cos((i * tau) / stops),
      i % 3 ? 3.5 : 5,
      gold,
      "#122d39",
      1.2,
    );
  function tag(u, v, str, color, side) {
    m.font = "650 17px system-ui";
    const w = m.measureText(str).width + 18;
    const left = side > 0 ? u + 22 : u - 22 - w;
    m.fillStyle = "#0d1e2aee";
    m.beginPath();
    m.roundRect(left, v - 14, w, 28, 7);
    m.fill();
    m.fillStyle = color;
    m.fillText(str, left + w / 2, v + 0.5);
  }
  circle(X(x), Y(z), 19, "#fff5d0", "#682e20", 2);
  m.drawImage(art.Fox8, X(x) - 16, Y(z) - 16, 32, 32);
  tag(X(x), Y(z), "Fox", "#ffdb92", bx < X(x) ? 1 : -1);
  circle(bx, by, 20, "#08354e", blue, 2.8);
  m.save();
  m.translate(bx, by);
  m.rotate(a);
  m.fillStyle = blue;
  m.beginPath();
  m.roundRect(-11, -3, 22, 14, 3);
  m.fill();
  m.beginPath();
  m.moveTo(-5, -5);
  m.lineTo(5, -5);
  m.lineTo(9, -13);
  m.lineTo(-9, -13);
  m.fill();
  m.restore();
  tag(bx, by, "Camera", blue, bx < 240 ? 1 : -1);
}
function explain() {
  $("hint").textContent = all.checked
    ? "The blue band shows how far the camera can reach as the fox explores. The yellow circle shows where it can go with the fox here."
    : "Choose Far side, then turn 45°. Walking moves the yellow circle. Turning moves the camera around it while the fox stays put.";
  $("detail").textContent = all.checked
    ? "The camera can get as close as 3.84 units to the orchard centre and as far as 10.56. The band shows the limits across all directions."
    : "For every 5 steps the fox walks, the circle’s centre moves 4. The camera always faces that centre from 7.2 units away.";
}
const instant = matchMedia("(prefers-reduced-motion: reduce)").matches;
function locate(u, v) {
  const f = 4.2 / Math.max(4.2, Math.hypot(u, v));
  x = u * f;
  z = v * f;
  for (const [tx, tz] of trees) {
    const dx = x - tx,
      dz = z - tz,
      r = Math.hypot(dx, dz);
    if (r < 0.45) {
      x = tx + (r ? (0.45 * dx) / r : 0.45);
      z = tz + (r ? (0.45 * dz) / r : 0);
    }
  }
}
function walk(to) {
  cancelAnimationFrame(move);
  const from = x,
    start = z,
    duration = Math.hypot(from, to - start) * 400,
    t = performance.now();
  heading = Math.atan2(-from, to - start);
  function tick(now) {
    const elapsed = Math.max(0, now - t),
      k = instant || !duration ? 1 : clamp(elapsed / duration, 0, 1);
    stride = k === 1 ? 0 : Math.floor(elapsed / 150) % 2;
    locate(from * (1 - k), start + (to - start) * k);
    paint();
    if (k < 1) move = requestAnimationFrame(tick);
  }
  tick(t);
}
function turn(delta) {
  cancelAnimationFrame(spin);
  const t = performance.now(),
    initial = step;
  function tick(now) {
    const distance = instant ? Math.abs(delta) : clamp(Math.floor((now - t) / 30), 0, Math.abs(delta));
    const traveled = Math.sign(delta) * distance;
    remaining = delta - traveled;
    const next = wrap(initial + traveled);
    if (step !== next) {
      step = next;
      paint();
    }
    if (remaining) spin = requestAnimationFrame(tick);
  }
  tick(t);
}
for (const button of document.querySelectorAll("[data-turn]")) {
  button.onclick = () => {
    stopKeys();
    turn(remaining + stepsPerStop * Number(button.dataset.turn));
  };
}
for (const button of document.querySelectorAll("[data-z]")) {
  button.onclick = () => {
    stopKeys();
    walk(Number(button.dataset.z));
  };
}
$("reset").onclick = () => {
  stopKeys();
  cancelAnimationFrame(move);
  cancelAnimationFrame(spin);
  x = 0;
  z = -2.65;
  step = remaining = heading = stride = 0;
  all.checked = false;
  explain();
  paint();
};
all.onchange = () => {
  explain();
  paint();
};
let dragging = false;
function point(e) {
  const rect = map.getBoundingClientRect();
  return [24 * ((e.clientX - rect.left) / rect.width - 0.5), 24 * (0.5 - (e.clientY - rect.top) / rect.height)];
}
map.onpointerdown = (e) => {
  stopKeys();
  const [u, v] = point(e);
  if (Math.hypot(u - x, v - z) > 0.96 && Math.abs(Math.hypot(u - 0.8 * x, v - 0.8 * z) - 7.2) < 1) {
    const target = stepsPerStop * Math.round((Math.atan2(0.8 * x - u, 0.8 * z - v) * stops) / tau);
    turn(wrap(target - step + revolution / 2) - revolution / 2);
    return;
  }
  if (Math.hypot(u, v) > 5.2) return;
  cancelAnimationFrame(move);
  stride = 0;
  dragging = true;
  map.setPointerCapture(e.pointerId);
  if (Math.hypot(u - x, v - z) > 0.9) {
    heading = Math.atan2(u - x, v - z);
    locate(u, v);
    paint();
  }
};
map.onpointermove = (e) => {
  if (!dragging) return;
  const [u, v] = point(e);
  if (Math.hypot(u - x, v - z) > 0.05) heading = Math.atan2(u - x, v - z);
  locate(u, v);
  paint();
};
map.onlostpointercapture = map.onpointercancel = map.onpointerup = () => (dragging = false);
const held = new Set();
let frame = 0,
  lastWalk = 0,
  nextTurn = 0;
const walking = () => held.has("ArrowUp") - held.has("ArrowDown");
const steering = () => held.has("ArrowRight") - held.has("ArrowLeft");
function advance(distance, now) {
  const angle = (step * tau) / revolution;
  heading = angle + (distance < 0 ? Math.PI : 0);
  stride = Math.floor(now / 150) % 2;
  locate(x + Math.sin(angle) * distance, z + Math.cos(angle) * distance);
  paint();
}
function steer(now) {
  turn(remaining + stepsPerStop * steering());
  nextTurn = now + 180;
}
function navigate(now) {
  if (steering() && !remaining && now >= nextTurn) steer(now);
  if (walking() && now > lastWalk) {
    advance(walking() * Math.min(now - lastWalk, 60) * 0.0025, now);
    lastWalk = now;
  }
  frame = requestAnimationFrame(navigate);
}
function stopKeys() {
  held.clear();
  cancelAnimationFrame(frame);
  frame = 0;
  if (stride) {
    stride = 0;
    paint();
  }
}
view.onpointerdown = () => view.focus({ preventScroll: true });
document.addEventListener(
  "keydown",
  (e) => {
    if (
      !ready ||
      dragging ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)
    )
      return;
    e.preventDefault();
    if (e.repeat || held.has(e.key)) return;
    held.add(e.key);
    cancelAnimationFrame(move);
    const now = performance.now();
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      if (walking()) advance(walking() * 0.2, now);
      lastWalk = now + 80;
    } else if (steering() && Math.abs(remaining) < 2 * stepsPerStop) steer(now);
    if (!frame) frame = requestAnimationFrame(navigate);
  },
  true,
);
document.addEventListener(
  "keyup",
  (e) => {
    if (!held.delete(e.key)) return;
    if (!held.size) stopKeys();
    else if (!walking()) {
      stride = 0;
      paint();
    }
  },
  true,
);
window.addEventListener("blur", stopKeys);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopKeys();
});
explain();
Promise.all(
  Object.entries(assets).map(([key, url]) => {
    const im = (art[key] = new Image());
    im.src = url;
    return im.decode();
  }),
)
  .then(() => {
    ready = true;
    explain();
    render();
  })
  .catch((e) => {
    console.error(e);
    $("hint").textContent = "The artwork failed to load. Reopen this guide to try again.";
  });
