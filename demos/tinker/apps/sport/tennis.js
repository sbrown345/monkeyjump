app({
  name: "Tennis",
  about: "Keeps the score: points, games, sets and tie-breaks",
  color: "#c6f135",
  icon: [
    "..####..",
    ".#.##.#.",
    "#..#..##",
    "#.#....#",
    "#....#.#",
    "##..#..#",
    ".#.##.#.",
    "..####..",
  ],
});

const POINTS = [0, 15, 30, 40];
const fresh = () => ({
  points: [0, 0],
  games: [0, 0],
  sets: [],
  serves: 0,
  winner: -1,
});
const my = keep({ match: fresh(), before: [] });

function shown(who) {
  const { points, games } = my.match,
    mine = points[who],
    other = points[1 - who];
  if (games[0] === 6 && games[1] === 6) return String(mine);
  if (mine >= 3 && other >= 3) return mine > other ? "Ad" : "40";
  return String(POINTS[Math.min(3, mine)]);
}

function draw() {
  const m = my.match;
  for (const who of [0, 1]) {
    const x = W * (who ? 0.52 : 0.09);
    color(who ? "#27516b" : "#4d6b1a");
    button("", x, H * 0.26, W * 0.39, H * 0.42, () => point(who));
    color(WHITE);
    text(shown(who), x + W * 0.195, H * 0.43, LARGE);
    text(m.games[who], x + W * 0.195, H * 0.6, SMALL);
    color(m.serves === who ? YELLOW : GRAY);
    text(who ? "Them" : "You", x + W * 0.195, H * 0.315, TINY);
  }
  color(WHITE);
  text(
    m.winner >= 0
      ? m.winner
        ? "They win"
        : "You win!"
      : m.sets.map((s) => s.join("-")).join("  ") || "First set",
    W / 2,
    H * 0.17,
    SMALL,
  );
  color(GRAY);
  button(
    "Undo",
    W * 0.37,
    H * 0.76,
    W * 0.26,
    H * 0.11,
    () => {
      if (my.before.length) my.match = my.before.pop();
    },
    TINY,
  );
}

function point(who) {
  if (my.match.winner >= 0) {
    my.match = fresh();
    my.before = [];
    return;
  }
  my.before = [...my.before, copy(my.match)].slice(-10);
  const m = my.match,
    other = 1 - who,
    tie = m.games[0] === 6 && m.games[1] === 6;
  m.points[who]++;
  if (tie && sum(m.points) % 2 === 1) m.serves = 1 - m.serves;
  if (
    m.points[who] < (tie ? 7 : 4) ||
    m.points[who] - m.points[other] < 2
  )
    return;
  // Whoever began a tie-break serves second in the next set.
  if (!tie || Math.ceil(sum(m.points) / 2) % 2 === 0)
    m.serves = 1 - m.serves;
  m.points = [0, 0];
  m.games[who]++;
  vibrate(80);
  if (m.games[who] < 6 || (m.games[who] - m.games[other] < 2 && !tie))
    return;
  m.sets.push(m.games);
  m.games = [0, 0];
  vibrate(300);
  if (m.sets.filter((s) => s[who] > s[other]).length === 2)
    m.winner = who;
}

function onButton(name) {
  if (name === "up") point(0);
  else if (name === "down") point(1);
  else if (my.before.length) my.match = my.before.pop();
}
function onMenu() {
  menu("Tennis", ["New match", "The other side serves"], (i) => {
    if (i) my.match.serves = 1 - my.match.serves;
    else {
      my.match = fresh();
      my.before = [];
    }
  });
}
