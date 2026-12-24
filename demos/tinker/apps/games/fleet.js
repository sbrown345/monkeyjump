app({
  name: "Fleet",
  about: "Find and sink the hidden ships",
  color: "#276d9b",
  icon: [
    "...#....",
    "...##...",
    "...###..",
    "...#....",
    "########",
    ".######.",
    "..####..",
    "........",
  ],
});

const SIDE = 7,
  CELLS = SIDE * SIDE,
  SIZES = [4, 3, 3, 2];
const my = keep({ best: 0 });
let sea, ships, shots;
deal();

function deal() {
  sea = Array(CELLS).fill(0);
  ships = [];
  shots = 0;
  for (const size of SIZES) {
    let cells = null;
    while (!cells) {
      const down = random(2) === 1,
        x = random(down ? SIDE : SIDE - size + 1),
        y = random(down ? SIDE - size + 1 : SIDE);
      const here = range(size).map(
        (k) => y * SIDE + x + k * (down ? SIDE : 1),
      );
      if (!ships.some((s) => s.some((c) => here.includes(c))))
        cells = here;
    }
    ships.push(cells);
  }
}

function draw() {
  grid(
    sea,
    SIDE,
    ["#1b3a52", "#3c6e91", ORANGE, RED],
    ["", "~", "*", "x"],
    shoot,
  );
  color(WHITE);
  const left = ships.filter((s) => s.some((c) => sea[c] !== 3)).length;
  text(
    left ? `${left} ships left` : `Won in ${shots}!`,
    W / 2,
    H * 0.09,
    SMALL,
  );
  color(GRAY);
  text(
    my.best ? `${shots} shots, best ${my.best}` : `${shots} shots`,
    W / 2,
    H * 0.91,
    TINY,
  );
}

function shoot(i) {
  if (ships.every((s) => sea[s[0]] === 3)) return deal();
  if (sea[i] !== 0) return;
  shots++;
  const ship = ships.find((s) => s.includes(i));
  sea[i] = ship ? 2 : 1;
  if (!ship) return;
  vibrate(120);
  if (ship.some((c) => sea[c] !== 2)) return;
  for (const c of ship) sea[c] = 3;
  toast("Sunk!");
  if (
    ships.every((s) => sea[s[0]] === 3) &&
    (!my.best || shots < my.best)
  )
    my.best = shots;
}
