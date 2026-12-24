app({
  name: "Reversi",
  about: "Trap the other side's discs to turn them over",
  color: "#2f855a",
  icon: [
    "........",
    "..##....",
    ".####...",
    ".####...",
    "..##.##.",
    "....#..#",
    "....#..#",
    ".....##.",
  ],
});

const SIDE = 6,
  CELLS = SIDE * SIDE;
const WAYS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [-1, -1],
  [1, -1],
  [-1, 1],
];
let board, result;
restart();

function restart() {
  board = Array(CELLS).fill(0);
  board[14] = board[21] = 2;
  board[15] = board[20] = 1;
  result = "";
}

function draw() {
  grid(board, SIDE, ["#1d5a3c", "#111111", "#f4f4f4"], null, play);
  color(WHITE);
  const mine = count(board, 1),
    others = count(board, 2);
  text(result || "You are black", W / 2, H * 0.09, SMALL);
  color(GRAY);
  text(`You ${mine} : ${others} Watch`, W / 2, H * 0.91, TINY);
}

// The discs that turn over if `who` plays cell i.
function turned(i, who) {
  const out = [];
  if (board[i] !== 0) return out;
  const x = i % SIDE,
    y = Math.floor(i / SIDE);
  for (const [dx, dy] of WAYS) {
    const line = [];
    let ax = x + dx,
      ay = y + dy;
    while (
      ax >= 0 &&
      ay >= 0 &&
      ax < SIDE &&
      ay < SIDE &&
      board[ay * SIDE + ax] === 3 - who
    ) {
      line.push(ay * SIDE + ax);
      ax += dx;
      ay += dy;
    }
    if (
      line.length &&
      ax >= 0 &&
      ay >= 0 &&
      ax < SIDE &&
      ay < SIDE &&
      board[ay * SIDE + ax] === who
    )
      for (const c of line) out.push(c);
  }
  return out;
}

function put(i, who) {
  const line = turned(i, who);
  if (!line.length) return false;
  for (const c of [i, ...line]) board[c] = who;
  return true;
}

function canPlay(who) {
  return range(CELLS).some((i) => turned(i, who).length > 0);
}

function watchPlays() {
  let best = -1,
    most = -100;
  for (let i = 0; i < CELLS; i++) {
    let worth = turned(i, 2).length;
    if (!worth) continue;
    if ([0, 5, 30, 35].includes(i)) worth += 20;
    if ([1, 4, 6, 7, 10, 11, 24, 25, 28, 29, 31, 34].includes(i))
      worth -= 6;
    if (worth > most) {
      most = worth;
      best = i;
    }
  }
  if (best >= 0) put(best, 2);
}

function play(i) {
  if (result) return restart();
  if (!put(i, 1)) return toast("That turns nothing over");
  watchPlays();
  while (!canPlay(1)) {
    if (!canPlay(2)) {
      const mine = count(board, 1),
        others = count(board, 2);
      result =
        mine > others
          ? "You win!"
          : mine < others
            ? "Watch wins"
            : "A draw";
      return;
    }
    toast("You can't move");
    watchPlays();
  }
}
