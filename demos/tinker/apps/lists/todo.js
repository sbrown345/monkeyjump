app({
  name: "To do",
  about: "Tasks with a day. Late ones turn red",
  color: "#4c6ef5",
  icon: [
    "#.######",
    "........",
    "#.######",
    "........",
    "#.######",
    "........",
    "#.####..",
    "........",
  ],
});

const WHEN = [
    "Today", "Tomorrow", "In 3 days", "Next week", "Some day",
  ],
  DAYS = [0, 1, 3, 7, null];
const my = keep({
  tasks: [{ what: "Try this app", day: today(), done: false }],
  finished: 0,
});

function label(t) {
  return t.day === null
    ? "Some day"
    : t.day < today()
      ? `Late: ${dateText(t.day)}`
      : t.day === today()
        ? "Today"
        : t.day === today() + 1
          ? "Tomorrow"
          : dateText(t.day);
}

function draw() {
  my.tasks.sort((a, b) => (a.day ?? 1000000) - (b.day ?? 1000000));
  color("#5c7cfa");
  rows(
    "To do",
    [
      { text: "+ Task", note: `${my.finished} finished so far` },
      ...my.tasks.map((t) => ({
        text: t.what,
        note: label(t),
        done: t.done,
        color: t.day !== null && t.day < today() ? RED : WHITE,
      })),
    ],
    (i) => (i ? change(my.tasks[i - 1]) : add()),
  );
}

function add() {
  ask("", (what) => {
    if (what)
      menu("When?", WHEN, (i) =>
        my.tasks.push({
          what,
          day: DAYS[i] === null ? null : today() + DAYS[i],
          done: false,
        }),
      );
  });
}

function change(t) {
  menu(t.what, ["Done", "Another day", "Delete"], (i) => {
    if (i === 1)
      return menu("When?", WHEN, (k) => {
        t.day = DAYS[k] === null ? null : today() + DAYS[k];
      });
    if (i === 0) {
      my.finished++;
      vibrate(80);
      toast("Done!");
    }
    my.tasks = my.tasks.filter((x) => x !== t);
  });
}
