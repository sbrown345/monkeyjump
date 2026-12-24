app({
  name: "Pegs",
  about: "Jump pegs over each other until one is left",
  color: "#b7791f",
  icon: [
    "..###...",
    "..#.#...",
    "#######.",
    "#..#..#.",
    "#######.",
    "..#.#...",
    "..###...",
    "........",
  ],
});

const SIDE = 7,
  CELLS = 49;
let cells, chosen, before;
restart();

function restart() {
  cells = range(CELLS).map((i) => {
    const x = i % SIDE,
      y = Math.floor(i / SIDE);
    return (x < 2 || x > 4) && (y < 2 || y > 4) ? -1 : i === 24 ? 0 : 1;
  });
  chosen = -1;
  before = [];
}

function draw() {
  const shown = cells.map((c, i) => (i === chosen ? 2 : c));
  grid(shown, SIDE, ["#2b2416", "#d69e4a", WHITE], null, press);
  color(WHITE);
  text(`${count(cells, 1)}`, W * 0.2, H * 0.2, SMALL);
  color(GRAY);
  button("Undo", W * 0.66, H * 0.76, W * 0.2, H * 0.09, undo, TINY);
}

function undo() {
  if (!before.length) return;
  cells = before.pop();
  chosen = -1;
}

function press(i) {
  if (cells[i] === 1) {
    chosen = i === chosen ? -1 : i;
    return;
  }
  if (cells[i] !== 0 || chosen < 0) return;
  const apart = Math.abs(i - chosen),
    middle = (i + chosen) / 2;
  const straight =
    apart === 14 ||
    (apart === 2 && Math.floor(i / SIDE) === Math.floor(chosen / SIDE));
  if (!straight || cells[middle] !== 1)
    return toast("Jump over one peg");
  before.push(copy(cells));
  if (before.length > 20) before.shift();
  cells[chosen] = cells[middle] = 0;
  cells[i] = 1;
  chosen = -1;
  const left = count(cells, 1);
  if (left === 1) {
    vibrate(300);
    toast("One peg! Perfect");
  }
}

function onMenu() {
  menu("Pegs", ["Start again"], restart);
}
