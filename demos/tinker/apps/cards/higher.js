app({
  name: "Hi-Lo",
  about: "Is the next card higher or lower?",
  color: "#c53030",
  icon: [
    "...#....",
    "..###...",
    ".#####..",
    "...#....",
    "....#...",
    "..#####.",
    "...###..",
    "....#...",
  ],
});

const my = keep({ best: 0 });
let deck = [],
  shown,
  streak = 0;
const next = () => {
  if (!deck.length) deck = shuffle(range(52));
  return deck.pop();
};
shown = next();
let last = null;

function draw() {
  playingCard(shown, W / 2, H * 0.44, H * 0.4);
  if (last !== null) playingCard(last, W * 0.2, H * 0.44, H * 0.2);
  color(WHITE);
  text(streak, W * 0.82, H * 0.42, LARGE);
  color(GRAY);
  text(`Best ${my.best}`, W / 2, H * 0.12, TINY);
  color(RED);
  buttons(["Lower", "Higher"], (i) => {
    last = shown;
    shown = next();
    const up = (shown % 13) - (last % 13);
    if (up === 0) return toast("The same: no harm done");
    if (up > 0 === (i === 1)) {
      streak++;
      my.best = Math.max(my.best, streak);
    } else {
      streak = 0;
      vibrate(200);
    }
  });
}
