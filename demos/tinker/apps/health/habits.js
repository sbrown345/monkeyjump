app({
  name: "Habits",
  about:
    "Tick off each day what you want to keep up, and see your streaks",
  color: "#4cd97b",
  icon: [
    ".......#",
    "......##",
    ".....##.",
    "#...##..",
    "##.##...",
    ".###....",
    "..#.....",
    "........",
  ],
});

const my = keep({
  habits: [
    { name: "Read", days: [] },
    { name: "Walk", days: [] },
    { name: "Stretch", days: [] },
  ],
});

const doneOn = (h, day) => h.days.includes(day);
function streak(h) {
  let day = doneOn(h, today()) ? today() : today() - 1,
    n = 0;
  while (doneOn(h, day)) {
    n++;
    day--;
  }
  return n;
}

function draw() {
  color(GREEN);
  rows(
    "Habits",
    [
      ...my.habits.map((h) => ({
        text: h.name,
        done: doneOn(h, today()),
        note: `${streak(h)} days in a row`,
      })),
      "+ New habit",
    ],
    (i) => {
      const h = my.habits[i];
      if (!h)
        return ask("", (name) => {
          if (name) my.habits.push({ name, days: [] });
        });
      if (doneOn(h, today())) h.days.shift();
      else {
        h.days = [today(), ...h.days].slice(0, 60);
        vibrate(60);
      }
    },
  );
}

function onMenu() {
  menu(
    "Remove which?",
    my.habits.map((h) => h.name),
    (i) => my.habits.splice(i, 1),
  );
}
