app({
  name: "Life",
  about: "Conway's Game of Life. Tap cells, then let them live",
  color: "#319795",
  icon: [
    "........",
    "...#....",
    "....#...",
    "..###...",
    "........",
    ".....##.",
    ".....##.",
    "........",
  ],
});

const SIDE = 12,
  CELLS = SIDE * SIDE;
let cells = Array(CELLS).fill(0);
let running = 0;
mix();

function mix() {
  cells = cells.map(() => (random(10) < 3 ? 1 : 0));
}

function draw() {
  grid(cells, SIDE, ["#15181d", TEAL], null, (i) => {
    cells[i] = 1 - cells[i];
  });
  color(running ? RED : TEAL);
  button(
    running ? "Stop" : "Live",
    W * 0.38,
    H * 0.87,
    W * 0.24,
    H * 0.09,
    toggle,
    TINY,
  );
}

// Counts neighbours by adding each living cell to those around it,
// which is quicker than looking round every cell.
function step() {
  const near = Array(CELLS).fill(0);
  for (let i = 0; i < CELLS; i++)
    if (cells[i])
      for (const n of around(i, SIDE, CELLS, true)) near[n]++;
  for (let i = 0; i < CELLS; i++)
    cells[i] = near[i] === 3 || (near[i] === 2 && cells[i]) ? 1 : 0;
}

function toggle() {
  clearInterval(running);
  running = running ? 0 : setInterval(step, 700);
}

function onMenu() {
  menu("Life", ["Random", "Clear"], (i) => (i ? cells.fill(0) : mix()));
}
