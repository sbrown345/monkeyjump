app({
  name: "Laps",
  about: "A stopwatch with laps that goes on while the app is closed",
  color: "#ecc94b",
  icon: [
    "...##...",
    "..####..",
    ".#....#.",
    "#...#..#",
    "#...#..#",
    "#...##.#",
    ".#....#.",
    "..####..",
  ],
});

// Whole seconds outlast the app. The tenths come from the watch's own
// clock while it is open.
const my = keep({ since: 0, before: 0, laps: [] });
let from = now() - (my.since ? (seconds() - my.since) * 1000 : 0);

const total = () => my.before + (my.since ? (now() - from) / 1000 : 0);
const lap = () => total() - sum(my.laps);
const shown = (s) =>
  `${duration(Math.floor(s))}${s < 3600 ? `.${Math.floor(s * 10) % 10}` : ""}`;

function draw() {
  color(YELLOW);
  if (pages(2) === 1) {
    const best = my.laps.length ? Math.min(...my.laps) : 0;
    return rows(
      "Laps",
      my.laps
        .map((l, i) => ({
          text: shown(l),
          note: `Lap ${i + 1}${l === best ? ", the best" : ""}`,
        }))
        .reverse(),
    );
  }
  card(
    my.laps.length
      ? `Lap ${my.laps.length + 1}: ${shown(lap())}`
      : "Stopwatch",
    shown(total()),
    my.laps.length ? `Last ${shown(my.laps[my.laps.length - 1])}` : "",
  );
  buttons(
    my.since
      ? ["Lap", "Stop"]
      : total() > 0
        ? ["Clear", "Start"]
        : ["Start"],
    (i) => {
      if (my.since) {
        if (i) stop();
        else {
          my.laps.push(lap());
          vibrate(60);
        }
      } else if (total() > 0 && !i) {
        my.before = 0;
        my.laps = [];
      } else {
        my.since = seconds();
        from = now();
      }
    },
  );
  if (my.since) refresh(100);
}

function stop() {
  my.before = total();
  my.since = 0;
}
