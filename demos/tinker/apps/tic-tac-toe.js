app({ name: "Tic-tac", color: "#4d9fff", icon: ["..#..#..", "..#..#..", "########", "..#..#..", "..#..#..", "########", "..#..#..", "..#..#.."] });

const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const COLORS = ["#23262d", "#4d9fff", "#ff7a59"];
const SIGNS = ["", "X", "O"];

let board = Array(9).fill(0);
let result = "";
let wins = load("wins", 0);

function draw() {
  grid(board, 3, COLORS, SIGNS);
  color(WHITE);
  text(result || "Your turn", W / 2, H * 0.1, SMALL);
  color(GRAY);
  text(result ? "Tap to play again" : `Won ${wins}`, W / 2, H * 0.9, TINY);
}

// The free cell of a line where `who` already has the other two, or -1.
function lastOf(who) {
  for (const line of LINES) {
    let mine = 0, free = -1;
    for (const cell of line) {
      if (board[cell] === who) mine++;
      else if (board[cell] === 0) free = cell;
    }
    if (mine === 2 && free >= 0) return free;
  }
  return -1;
}

function won(who) { return LINES.some((line) => board[line[0]] === who && board[line[1]] === who && board[line[2]] === who); }

function reply() {
  let cell = lastOf(2);
  if (cell < 0) cell = lastOf(1);
  if (cell < 0 && board[4] === 0) cell = 4;
  const free = [0, 2, 6, 8, 1, 3, 5, 7].filter((c) => board[c] === 0);
  if (cell < 0) cell = free[random(Math.min(free.length, 2))];
  board[cell] = 2;
}

function onTap(x, y) {
  if (result) {
    board.fill(0);
    result = "";
    return;
  }
  const cell = cellAt(x, y);
  if (cell < 0 || board[cell] !== 0) return;
  board[cell] = 1;
  if (won(1)) {
    result = "You win!";
    wins++;
    save("wins", wins);
    return vibrate(200);
  }
  if (board.includes(0)) reply();
  if (won(2)) result = "Watch wins";
  else if (!board.includes(0)) result = "A draw";
}
