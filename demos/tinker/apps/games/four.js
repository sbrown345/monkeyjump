app({
  name: "Four",
  about: "Drop discs and connect four before the watch does",
  color: "#2b6cb0",
  icon: [
    "........",
    ".##..##.",
    ".##..##.",
    "........",
    "........",
    ".##..##.",
    ".##..##.",
    "........",
  ],
});

const COLUMNS = 7,
  ROWS = 6,
  CELLS = COLUMNS * ROWS;
const my = keep({ wins: 0, losses: 0 });
let board = Array(CELLS).fill(0);
let result = "";

function draw() {
  grid(board, COLUMNS, ["#1a2740", YELLOW, RED], null, play);
  color(WHITE);
  text(result || "Your turn", W / 2, H * 0.09, SMALL);
  color(GRAY);
  text(`${my.wins} : ${my.losses}`, W / 2, H * 0.91, TINY);
}

// The cell where a disc in this column lands, or -1 when it is full.
function landing(column) {
  for (let i = column + CELLS - COLUMNS; i >= 0; i -= COLUMNS)
    if (board[i] === 0) return i;
  return -1;
}

function tryOut(who) {
  for (let c = 0; c < COLUMNS; c++) {
    const i = landing(c);
    if (i < 0) continue;
    board[i] = who;
    const wins = inRow(board, COLUMNS, who, 4);
    board[i] = 0;
    if (wins) return i;
  }
  return -1;
}

function reply() {
  let i = tryOut(2);
  if (i < 0) i = tryOut(1);
  if (i >= 0) return i;
  // The middle columns take part in the most lines. It avoids a cell
  // that lets you win on top of it.
  const open = [3, 2, 4, 3, 1, 5, 0, 6]
    .map(landing)
    .filter((c) => c >= 0);
  const safe = open.filter((c) => {
    if (c < COLUMNS) return true;
    board[c - COLUMNS] = 1;
    const loses = inRow(board, COLUMNS, 1, 4);
    board[c - COLUMNS] = 0;
    return !loses;
  });
  const from = safe.length ? safe : open;
  return from[random(Math.min(3, from.length))];
}

function play(cell) {
  if (result) {
    board.fill(0);
    result = "";
    return;
  }
  const i = landing(cell % COLUMNS);
  if (i < 0) return toast("That column is full");
  board[i] = 1;
  if (inRow(board, COLUMNS, 1, 4)) {
    my.wins++;
    result = "You win!";
    return vibrate(200);
  }
  if (!board.includes(0)) {
    result = "A draw";
    return;
  }
  board[reply()] = 2;
  if (inRow(board, COLUMNS, 2, 4)) {
    my.losses++;
    result = "Watch wins";
  } else if (!board.includes(0)) result = "A draw";
}
