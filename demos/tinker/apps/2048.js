app({ name: "2048", color: "#e4572e", icon: ["####.####", "#..#.#..#", "#..#.#..#", "####.####", ".........", "####.####", "####.#..#", "####.#..#", "####.####"] });

const COLORS = ["#23262d", "#3a4a63", "#3f6ea8", "#2f9e8f", "#4cb963", "#a3b83b", "#e0b13a", "#ee8f3c", "#e4572e", "#d63f6c", "#a64ac9", "#ffd93d"];
const LABELS = ["", 2, 4, 8, 16, 32, 64, 128, 256, 512, "1K", "2K"];

let cells = load("cells", null);
let score = load("score", 0);
let best = load("best", 0);
let over = false;
if (!cells) restart();

function restart() {
  cells = Array(16).fill(0);
  score = 0;
  over = false;
  drop();
  drop();
}

function drop() {
  const free = [];
  for (let i = 0; i < 16; i++) if (cells[i] === 0) free.push(i);
  if (free.length) cells[free[random(free.length)]] = random(10) ? 1 : 2;
}

function draw() {
  grid(cells, 4, COLORS, LABELS);
  color(WHITE);
  text(over ? "Game over" : score, W / 2, H * 0.09, SMALL);
  color(GRAY);
  text(over ? "Tap to play again" : `Best ${best}`, W / 2, H * 0.91, TINY);
}

// Slides one row or column towards its first cell. `step` is how far apart its cells are.
function slide(first, step) {
  const kept = [];
  let joined = false, moved = false;
  for (let i = 0; i < 4; i++) {
    const v = cells[first + i * step];
    if (v === 0) continue;
    if (!joined && kept.length && kept[kept.length - 1] === v) {
      kept[kept.length - 1] = v + 1;
      score += 1 << (v + 1);
      joined = true;
    } else {
      kept.push(v);
      joined = false;
    }
  }
  for (let i = 0; i < 4; i++) {
    const v = i < kept.length ? kept[i] : 0, at = first + i * step;
    if (cells[at] !== v) { cells[at] = v; moved = true; }
  }
  return moved;
}

function stuck() {
  for (let i = 0; i < 16; i++) {
    if (cells[i] === 0) return false;
    if (i % 4 < 3 && cells[i] === cells[i + 1]) return false;
    if (i < 12 && cells[i] === cells[i + 4]) return false;
  }
  return true;
}

function onSwipe(way) {
  if (over) return;
  let moved = false;
  for (let i = 0; i < 4; i++) {
    let slid = false;
    if (way === "left") slid = slide(i * 4, 1);
    if (way === "right") slid = slide(i * 4 + 3, -1);
    if (way === "up") slid = slide(i, 4);
    if (way === "down") slid = slide(i + 12, -4);
    moved = slid || moved;
  }
  if (!moved) return;
  drop();
  over = stuck();
  if (score > best) best = score;
}

function onTap() { if (over) restart(); }

function onBack() {
  save("cells", over ? null : cells);
  save("score", over ? 0 : score);
  save("best", best);
  return false;
}
