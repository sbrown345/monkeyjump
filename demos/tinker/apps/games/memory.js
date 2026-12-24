app({
  name: "Pairs",
  about: "Turn two tiles at a time and find the pairs",
  color: "#8e5bd0",
  icon: [
    "###..###",
    "#.#..#.#",
    "#.#..#.#",
    "###..###",
    "........",
    "###..###",
    "###..###",
    "###..###",
  ],
});

const COLORS = [
  "#2a2d35",
  RED,
  ORANGE,
  YELLOW,
  GREEN,
  TEAL,
  BLUE,
  PURPLE,
  PINK,
];
const my = keep({ best: 0 });
let tiles,
  shown,
  first,
  second,
  turns,
  timer = 0;
deal();

function deal() {
  tiles = shuffle([...range(8), ...range(8)].map((v) => v + 1));
  shown = Array(16).fill(0);
  first = second = -1;
  turns = 0;
}

function draw() {
  grid(
    shown,
    4,
    COLORS,
    ["", "A", "B", "C", "D", "E", "F", "G", "H"],
    turn,
  );
  color(WHITE);
  text(`${turns} turns`, W / 2, H * 0.09, SMALL);
  color(GRAY);
  text(
    my.best ? `Best ${my.best}` : "Find 8 pairs",
    W / 2,
    H * 0.91,
    TINY,
  );
}

function hide() {
  clearInterval(timer);
  if (second < 0) return;
  shown[first] = shown[second] = 0;
  first = second = -1;
}

function turn(i) {
  if (!shown.includes(0)) return deal();
  hide();
  if (shown[i]) return;
  shown[i] = tiles[i];
  if (first < 0) {
    first = i;
    return;
  }
  turns++;
  if (tiles[first] !== tiles[i]) {
    second = i;
    timer = setTimeout(hide, 1200);
    return;
  }
  first = -1;
  vibrate(60);
  if (shown.includes(0)) return;
  if (!my.best || turns < my.best) my.best = turns;
  toast("All found!");
}
