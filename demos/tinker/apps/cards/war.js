app({
  name: "War",
  about: "Turn a card each. The higher one takes both",
  color: "#9b2c2c",
  icon: [
    "#......#",
    ".#....#.",
    "..#..#..",
    "...##...",
    "...##...",
    ".##..##.",
    "##....##",
    "#......#",
  ],
});

let mine, theirs, table, said;
restart();

function restart() {
  const deck = shuffle(range(52));
  mine = deck.slice(0, 26);
  theirs = deck.slice(26);
  table = [];
  said = "26 cards each";
}

const rank = (c) => (c % 13 === 0 ? 13 : c % 13);

function turn() {
  if (!mine.length || !theirs.length) return restart();
  const stake = [];
  let a, b;
  do {
    a = mine.shift();
    b = theirs.shift();
    stake.push(a, b);
    if (rank(a) === rank(b)) vibrate(100);
  } while (rank(a) === rank(b) && mine.length && theirs.length);
  table = [a, b];
  const wins = rank(a) > rank(b),
    to = wins ? mine : theirs;
  for (const c of shuffle(stake)) to.push(c);
  said = `${wins ? "You take" : "Watch takes"} ${stake.length}`;
  if (!mine.length || !theirs.length)
    said = mine.length ? "You win the war!" : "The watch wins the war";
}

function draw() {
  color(GRAY);
  text(
    `You ${mine.length} : ${theirs.length} Watch`,
    W / 2,
    H * 0.12,
    TINY,
  );
  playingCard(table[0], W * 0.32, H * 0.38, H * 0.36);
  playingCard(table[1], W * 0.68, H * 0.38, H * 0.36);
  color(WHITE);
  text(said, W / 2, H * 0.64, SMALL);
  color(RED);
  buttons(["Turn"], turn);
}
