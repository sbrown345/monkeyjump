app({
  name: "Solitaire",
  about: "Golf solitaire: play cards one higher or lower than the last",
  color: "#22543d",
  icon: [
    "######..",
    "#....#..",
    "#....###",
    "#....#.#",
    "#....#.#",
    "######.#",
    "..#....#",
    "..######",
  ],
});

const my = keep({ best: 35, won: 0 });
let columns, stock, last;
deal();

function deal() {
  const deck = shuffle(range(52));
  columns = range(7).map((c) => deck.splice(0, 4));
  stock = deck.splice(0, 20);
  last = stock.pop();
}

const left = () => sum(columns.map((c) => c.length));
const fits = (card) => {
  const d = Math.abs((card % 13) - (last % 13));
  return d === 1 || d === 12;
};

function draw() {
  clear("#0f2a1e");
  columns.forEach((column, i) =>
    column.forEach((card, k) =>
      playingCard(
        card,
        W * (0.17 + i * 0.11),
        H * (0.25 + k * 0.075),
        H * 0.15,
      ),
    ),
  );
  playingCard(last, W / 2, H * 0.7, H * 0.22);
  if (stock.length) playingCard(null, W * 0.3, H * 0.7, H * 0.18);
  color(WHITE);
  text(stock.length, W * 0.3, H * 0.84, TINY);
  text(left() ? `${left()} left` : "Won!", W * 0.7, H * 0.7, TINY);
  color(GRAY);
  text(`Best ${my.best}`, W / 2, H * 0.09, TINY);
}

function stuck() {
  return (
    !stock.length &&
    !columns.some((c) => c.length && fits(c[c.length - 1]))
  );
}

function onTap(x, y) {
  if (!left() || stuck()) return deal();
  if (y > H * 0.58) {
    if (stock.length) last = stock.pop();
  } else {
    const column = columns[Math.floor((x / W - 0.115) / 0.11)];
    if (!column || !column.length) return;
    if (!fits(column[column.length - 1])) return vibrate(40);
    last = column.pop();
  }
  my.best = Math.min(my.best, left());
  if (!left()) {
    my.won++;
    vibrate(400);
  } else if (stuck()) toast("Stuck: tap to deal again");
}

function onButton(name) {
  if (name === "start" || !left() || stuck()) return onTap(0, H);
  const at = columns.findIndex(
    (c) => c.length && fits(c[c.length - 1]),
  );
  if (at < 0) toast("Nothing fits: press Start");
  else onTap(W * (0.17 + at * 0.11), 0);
}
