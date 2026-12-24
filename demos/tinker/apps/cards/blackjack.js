app({
  name: "Blackjack",
  about: "Get closer to 21 than the dealer",
  color: "#276749",
  icon: [
    "######..",
    "#....#..",
    "#.##.###",
    "#.##.#.#",
    "#....#.#",
    "######.#",
    "..#....#",
    "..######",
  ],
});

const my = keep({ chips: 100 });
let deck, mine, theirs, said;
deal();

function deal() {
  deck = shuffle(range(52));
  mine = [deck.pop(), deck.pop()];
  theirs = [deck.pop(), deck.pop()];
  said = "";
  if (my.chips < 10) my.chips = 100;
  if (worth(mine) === 21) stand();
}

function worth(hand) {
  let total = 0,
    aces = 0;
  for (const c of hand) {
    const rank = (c % 13) + 1;
    total += rank === 1 ? 11 : Math.min(rank, 10);
    if (rank === 1) aces++;
  }
  for (; total > 21 && aces; aces--) total -= 10;
  return total;
}

function show(hand, y, hidden) {
  const apart = Math.min(W * 0.16, (W * 0.6) / hand.length);
  hand.forEach((c, i) =>
    playingCard(
      hidden && i === 1 ? null : c,
      W / 2 + (i - (hand.length - 1) / 2) * apart,
      y,
      H * 0.23,
    ),
  );
}

function draw() {
  clear("#123524");
  show(theirs, H * 0.24, !said);
  show(mine, H * 0.52, false);
  color(WHITE);
  text(said ? worth(theirs) : "?", W * 0.12, H * 0.3, SMALL);
  text(worth(mine), W * 0.12, H * 0.5, SMALL);
  text(my.chips, W * 0.89, H * 0.5, TINY);
  text(said, W / 2, H * 0.68, SMALL);
  color(said ? YELLOW : GREEN);
  buttons(said ? ["Deal"] : ["Hit", "Stand"], (i) => {
    if (said) return deal();
    if (i) return stand();
    mine.push(deck.pop());
    if (worth(mine) > 21) {
      said = "Bust";
      my.chips -= 10;
    } else if (worth(mine) === 21) stand();
  });
}

function stand() {
  while (worth(theirs) < 17) theirs.push(deck.pop());
  const a = worth(mine),
    b = worth(theirs);
  if (b > 21 || a > b) {
    said = "You win";
    my.chips += a === 21 && mine.length === 2 ? 15 : 10;
  } else if (a === b) said = "Nobody wins";
  else {
    said = "Dealer wins";
    my.chips -= 10;
  }
}
