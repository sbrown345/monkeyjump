app({
  name: "Poker",
  about: "Five-card draw. Tap the cards to hold, then draw",
  color: "#2b6cb0",
  icon: [
    "...##...",
    "..####..",
    ".######.",
    "########",
    "########",
    ".#.##.#.",
    "...##...",
    "..####..",
  ],
});

const my = keep({ chips: 50 });
const PAYS = [
  ["Straight flush", 50],
  ["Four of a kind", 25],
  ["Full house", 9],
  ["Flush", 6],
  ["Straight", 4],
  ["Three of a kind", 3],
  ["Two pairs", 2],
  ["Jacks or better", 1],
  ["Nothing", 0],
];
let deck, hand, held, drawn, said;
deal();

function deal() {
  if (my.chips < 1) my.chips = 50;
  my.chips--;
  deck = shuffle(range(52));
  hand = deck.splice(0, 5);
  held = Array(5).fill(false);
  drawn = false;
  said = "Tap what you keep";
}

function rate() {
  const ranks = hand.map((c) => c % 13).sort((a, b) => a - b),
    counts = range(13).map((r) => count(ranks, r));
  const flush = hand.every(
    (c) => Math.floor(c / 13) === Math.floor(hand[0] / 13),
  );
  const straight =
    !counts.some((n) => n > 1) &&
    (ranks[4] - ranks[0] === 4 || (ranks[0] === 0 && ranks[1] === 9));
  const pairs = count(counts, 2);
  if (flush && straight) return 0;
  if (counts.includes(4)) return 1;
  if (counts.includes(3) && pairs) return 2;
  if (flush) return 3;
  if (straight) return 4;
  if (counts.includes(3)) return 5;
  if (pairs === 2) return 6;
  return counts[0] === 2 || counts.slice(10).includes(2) ? 7 : 8;
}

function draw() {
  hand.forEach((c, i) =>
    playingCard(
      c,
      W * (0.18 + i * 0.16),
      H * (held[i] ? 0.38 : 0.43),
      H * 0.21,
    ),
  );
  color(YELLOW);
  text(`${my.chips} chips`, W / 2, H * 0.14, SMALL);
  color(WHITE);
  text(said, W / 2, H * 0.62, SMALL);
  color(BLUE);
  buttons([drawn ? "Deal" : "Draw"], () => {
    if (drawn) return deal();
    hand = hand.map((c, i) => (held[i] ? c : deck.pop()));
    held.fill(false);
    drawn = true;
    const [name, pays] = PAYS[rate()];
    my.chips += pays;
    said = pays ? `${name}: +${pays}` : name;
  });
}

function hold(i) {
  if (!drawn && i >= 0 && i < 5) held[i] = !held[i];
}
function onTap(x, y) {
  if (y > H * 0.25 && y < H * 0.56)
    hold(Math.floor((x / W - 0.1) / 0.16));
}

let at = -1;
function onButton(name) {
  if (name === "start") {
    if (at >= 0 && !drawn) hold(at);
    return;
  }
  at = (at + (name === "down" ? 1 : 4)) % 5;
  hold(at);
}
