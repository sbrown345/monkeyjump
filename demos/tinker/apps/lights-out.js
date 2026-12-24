app({ name: "Lights", color: "#d9a400", icon: ["..####..", ".#....#.", "#......#", "#......#", ".#....#.", "..####..", "..####..", "...##..."] });

const SIDE = 5;
let lit = [];
let moves = 0;
let level = load("level", 1);
deal();

function press(i) {
  lit[i] = 1 - lit[i];
  if (i % SIDE > 0) lit[i - 1] = 1 - lit[i - 1];
  if (i % SIDE < SIDE - 1) lit[i + 1] = 1 - lit[i + 1];
  if (i >= SIDE) lit[i - SIDE] = 1 - lit[i - SIDE];
  if (i < SIDE * (SIDE - 1)) lit[i + SIDE] = 1 - lit[i + SIDE];
}

// Pressing cells from a dark board makes one that can always be solved.
function deal() {
  lit = Array(SIDE * SIDE).fill(0);
  moves = 0;
  while (!lit.includes(1)) for (let i = 0; i < level + 1; i++) press(random(SIDE * SIDE));
}

function draw() {
  grid(lit, SIDE, ["#2a2618", "#ffd93d"]);
  color(WHITE);
  text(`Level ${level}`, W / 2, H * 0.09, SMALL);
  color(GRAY);
  text(moves === 1 ? "1 move" : `${moves} moves`, W / 2, H * 0.91, TINY);
}

function onTap(x, y) {
  const cell = cellAt(x, y);
  if (cell < 0) return;
  press(cell);
  moves++;
  if (lit.includes(1)) return;
  level++;
  save("level", level);
  toast("Solved!");
  vibrate(200);
  deal();
}
