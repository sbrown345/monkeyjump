app({
  name: "Bubbles",
  about: "Pop groups of one colour. Bigger groups score more",
  color: "#00a3c4",
  icon: [
    ".##..##.",
    "####.###",
    "####.##.",
    ".##.....",
    ".....##.",
    "..#.####",
    ".##.####",
    "..#..##.",
  ],
});

const SIDE = 8,
  CELLS = 64;
const my = keep({ best: 0 });
let cells, score;
deal();

function deal() {
  cells = range(CELLS).map(() => 1 + random(4));
  score = 0;
}

function group(i) {
  const found = [i],
    todo = [i];
  while (todo.length)
    for (const n of around(todo.pop(), SIDE, CELLS))
      if (cells[n] === cells[i] && !found.includes(n)) {
        found.push(n);
        todo.push(n);
      }
  return found;
}

function stuck() {
  return !cells.some(
    (v, i) =>
      v > 0 && around(i, SIDE, CELLS).some((n) => cells[n] === v),
  );
}

function draw() {
  grid(cells, SIDE, [BLACK, RED, YELLOW, GREEN, BLUE], null, pop);
  color(WHITE);
  text(score, W / 2, H * 0.08, SMALL);
  color(GRAY);
  text(`Best ${my.best}`, W / 2, H * 0.92, TINY);
}

// What is above falls down, and empty columns close up.
function settle() {
  const columns = [];
  for (let x = 0; x < SIDE; x++) {
    const column = range(SIDE)
      .map((y) => cells[y * SIDE + x])
      .filter((v) => v > 0);
    if (column.length)
      columns.push([...Array(SIDE - column.length).fill(0), ...column]);
  }
  cells = range(CELLS).map((i) =>
    columns[i % SIDE] ? columns[i % SIDE][Math.floor(i / SIDE)] : 0,
  );
}

function pop(i) {
  if (!cells[i]) return;
  const found = group(i);
  if (found.length < 2) return;
  for (const c of found) cells[c] = 0;
  score += (found.length - 1) * (found.length - 1);
  settle();
  if (!stuck()) return;
  my.best = Math.max(my.best, score);
  toast(`${score} points`);
  setTimeout(deal, 2000);
}
