app({
  name: "Lights",
  about: "A press flips a lamp and its neighbours. Put them all out",
  color: "#d9a400",
  icon: [
    "..####..",
    ".#....#.",
    "#......#",
    "#......#",
    ".#....#.",
    "..####..",
    "..####..",
    "...##...",
  ],
});

const SIDE = 5,
  CELLS = SIDE * SIDE;
const my = keep({ level: 1 });
let lit = [];
let moves = 0;
deal();

function flip(i) {
  for (const k of [i, ...around(i, SIDE, CELLS)]) lit[k] = 1 - lit[k];
}

// Pressing cells from a dark board makes one that can always be solved.
function deal() {
  lit = Array(CELLS).fill(0);
  moves = 0;
  while (!lit.includes(1))
    for (let i = 0; i <= my.level; i++) flip(random(CELLS));
}

function draw() {
  grid(lit, SIDE, ["#2a2618", "#ffd93d"], null, press);
  color(WHITE);
  text(`Level ${my.level}`, W / 2, H * 0.09, SMALL);
  color(GRAY);
  text(
    moves === 1 ? "1 move" : `${moves} moves`,
    W / 2,
    H * 0.91,
    TINY,
  );
}

function press(i) {
  flip(i);
  moves++;
  if (lit.includes(1)) return;
  my.level++;
  toast("Solved!");
  vibrate(200);
  deal();
}
