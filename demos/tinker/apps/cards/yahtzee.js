app({
  name: "Yacht",
  about: "Three rolls of five dice to fill each line of the score",
  color: "#dd6b20",
  icon: [
    "######..",
    "#.##.#..",
    "#....#..",
    "#.##.###",
    "######.#",
    "..#.##.#",
    "..#....#",
    "..######",
  ],
});

const LINES = [
  "Ones", "Twos", "Threes", "Fours", "Fives", "Sixes", "Three alike",
  "Four alike", "Full house", "Straight of 4", "Straight of 5", "Yacht",
  "Chance",
];
const my = keep({ best: 0 });
let dice, held, rolls, scores;
restart();

function restart() {
  scores = Array(13).fill(null);
  turn();
}

function turn() {
  held = Array(5).fill(false);
  dice = Array(5).fill(1);
  rolls = 0;
  roll();
}

function roll() {
  if (rolls === 3) return;
  dice = dice.map((d, i) => (held[i] ? d : 1 + random(6)));
  rolls++;
}

function worth(line) {
  const counts = range(7).map((n) => count(dice, n)),
    most = Math.max(...counts);
  if (line < 6) return counts[line + 1] * (line + 1);
  if (line === 6) return most >= 3 ? sum(dice) : 0;
  if (line === 7) return most >= 4 ? sum(dice) : 0;
  if (line === 8)
    return counts.includes(3) && counts.includes(2) ? 25 : 0;
  if (line === 11) return most === 5 ? 50 : 0;
  if (line === 12) return sum(dice);
  let run = 0,
    longest = 0;
  for (let n = 1; n < 7; n++) {
    run = counts[n] ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  return line === 9
    ? longest >= 4
      ? 30
      : 0
    : longest === 5 || longest === 6
      ? 40
      : 0;
}

function total() {
  return (
    sum(scores.map((s) => s ?? 0)) +
    (sum(scores.slice(0, 6).map((s) => s ?? 0)) >= 63 ? 35 : 0)
  );
}

function draw() {
  const left = count(scores, null);
  color(ORANGE);
  if (!left) {
    card("Yacht", total(), `Best ${my.best}`);
    return buttons(["Again"], restart);
  }
  text(`${total()} points, ${left} to go`, W / 2, H * 0.14, TINY);
  dice.forEach((d, i) => {
    color(held[i] ? ORANGE : WHITE);
    button(
      d,
      W * (0.1 + i * 0.165),
      H * (i % 4 ? 0.33 : 0.36),
      W * 0.145,
      W * 0.145,
      () => {
        held[i] = !held[i];
      },
      LARGE,
    );
  });
  color(GRAY);
  text(
    rolls < 3
      ? `Tap to hold · ${3 - rolls} rolls left`
      : "Choose a line",
    W / 2,
    H * 0.6,
    TINY,
  );
  color(ORANGE);
  buttons(rolls < 3 ? ["Score", "Roll"] : ["Score"], (i) =>
    i ? roll() : choose(),
  );
}

function choose() {
  const open = range(13).filter((i) => scores[i] === null),
    points = open.map(worth);
  const items = open.map((line, k) => ({
    text: LINES[line],
    note: `${points[k]} points`,
  }));
  screen(() => {
    color(ORANGE);
    rows("Score where?", items, (k) => {
      scores[open[k]] = points[k];
      back();
      if (scores.includes(null)) return turn();
      my.best = Math.max(my.best, total());
    });
  });
}
