app({
  name: "Darts",
  about: "Counts down from 501 for two, and suggests how to finish",
  color: "#1a936f",
  icon: [
    "..####..",
    ".#.##.#.",
    "#..##..#",
    "########",
    "########",
    "#..##..#",
    ".#.##.#.",
    "..####..",
  ],
});

const FINISH = {
  170: "T20 T20 Bull",
  167: "T20 T19 Bull",
  160: "T20 T20 D20",
  141: "T20 T19 D12",
  121: "T20 T11 D14",
  120: "T20 S20 D20",
  110: "T20 Bull",
  107: "T19 Bull",
  104: "T18 Bull",
  101: "T17 Bull",
  100: "T20 D20",
  98: "T20 D19",
  96: "T20 D18",
  90: "T18 D18",
  81: "T19 D12",
  80: "T20 D10",
  76: "T20 D8",
  70: "T18 D8",
};
const my = keep({
  from: 501,
  left: [501, 501],
  turn: 0,
  legs: [0, 0],
  before: [],
});

function hint(n) {
  if (n < 2) return "";
  if (n <= 40) return n % 2 ? `S1 D${(n - 1) / 2}` : `D${n / 2}`;
  return n <= 60 ? `S${n - 40} D20` : (FINISH[String(n)] ?? "");
}

function draw() {
  const { turn, left } = my;
  color(turn ? ORANGE : TEAL);
  card(
    `Player ${turn + 1}`,
    left[turn],
    hint(left[turn]) ||
      `Other ${left[1 - turn]}, legs ${my.legs.join(" : ")}`,
  );
  buttons(["Undo", "Score"], (i) => {
    if (i) return askNumber("Three darts", 60, 0, 180, thrown);
    if (my.before.length) [my.left, my.turn] = my.before.pop();
  });
}

function thrown(n) {
  const { turn, left } = my,
    rest = left[turn] - n;
  my.before = [...my.before, [copy(left), turn]].slice(-12);
  my.turn = 1 - turn;
  if (rest === 1 || rest < 0) return toast("Bust");
  left[turn] = rest;
  if (rest > 0) return;
  my.legs[turn]++;
  my.left = [my.from, my.from];
  my.before = [];
  vibrate(400);
  toast(`Player ${turn + 1} wins the leg`);
}

function onMenu() {
  menu("New game", [301, 501, 701], (i, from) => {
    my.from = Number(from);
    my.left = [my.from, my.from];
    my.legs = [0, 0];
    my.turn = 0;
    my.before = [];
  });
}
