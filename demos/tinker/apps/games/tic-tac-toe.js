app({
  name: "Tic-tac",
  about: "Three in a row against the watch",
  color: "#4d9fff",
  icon: [
    "..#..#..",
    "..#..#..",
    "########",
    "..#..#..",
    "..#..#..",
    "########",
    "..#..#..",
    "..#..#..",
  ],
});

const my = keep({ wins: 0 });
let board = Array(9).fill(0);
let result = "";

function draw() {
  grid(board, 3, [DARK, BLUE, ORANGE], ["", "X", "O"], play);
  color(WHITE);
  text(result || "Your turn", W / 2, H * 0.1, SMALL);
  color(GRAY);
  text(
    result ? "Press a cell for a new game" : `Won ${my.wins}`,
    W / 2,
    H * 0.9,
    TINY,
  );
}

function free() {
  return range(9).filter((i) => board[i] === 0);
}

// The free cell that gives `who` three in a row, or -1.
function winning(who) {
  for (const i of free()) {
    board[i] = who;
    const wins = inRow(board, 3, who, 3);
    board[i] = 0;
    if (wins) return i;
  }
  return -1;
}

function play(i) {
  if (result) {
    board.fill(0);
    result = "";
    return;
  }
  if (board[i] !== 0) return;
  board[i] = 1;
  if (inRow(board, 3, 1, 3)) {
    result = "You win!";
    my.wins++;
    return vibrate(200);
  }
  if (!free().length) {
    result = "A draw";
    return;
  }
  let reply = winning(2);
  if (reply < 0) reply = winning(1);
  if (reply < 0) reply = board[4] === 0 ? 4 : pick(free());
  board[reply] = 2;
  if (inRow(board, 3, 2, 3)) result = "Watch wins";
}
