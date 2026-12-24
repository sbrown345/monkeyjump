app({
  name: "Pomodoro",
  about: "25 minutes of work, 5 of rest, and a long rest after four",
  color: "#e53e3e",
  icon: [
    "...#....",
    "..###.#.",
    ".#.#.#..",
    "#######.",
    "########",
    "########",
    ".######.",
    "..####..",
  ],
});

const LENGTH = { work: 25 * 60, rest: 5 * 60, long: 15 * 60 },
  NAMES = { work: "Work", rest: "Rest", long: "Long rest" };
const my = keep({ next: "work" });
const day = keepToday({ done: 0 });
const running = () =>
  Object.keys(LENGTH).find((k) => alarmLeft(k) !== null);

function draw() {
  const at = running(),
    kind = at ?? my.next,
    left = at ? alarmLeft(at) : LENGTH[kind];
  color(kind === "work" ? RED : GREEN);
  gauge(at ? left / LENGTH[kind] : 0);
  card(NAMES[kind], duration(left), `${day.done} done today`);
  buttons(at ? ["Stop"] : ["Skip", "Start"], (i) => {
    if (at) alarm(at, 0);
    else if (i) alarm(kind, LENGTH[kind]);
    else my.next = kind === "work" ? "rest" : "work";
  });
  if (at) refresh(1000);
}

function onAlarm(name) {
  if (name === "work") {
    day.done++;
    my.next = day.done % 4 ? "rest" : "long";
  } else my.next = "work";
  toast(`${NAMES[my.next]} is next`);
}
