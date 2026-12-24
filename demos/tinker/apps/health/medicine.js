app({
  name: "Pills",
  about: "What to take today, with an alarm for the next dose",
  color: "#f56565",
  icon: [
    "..###...",
    ".#...#..",
    "#.....#.",
    "#######.",
    "########",
    ".#######",
    "..#####.",
    "...###..",
  ],
});

const my = keep({ pills: [{ name: "Vitamin D", hours: 24, last: 0 }] });

function when(p) {
  if (!p.last) return "Not taken yet";
  const wait = p.last + p.hours * 3600 - seconds();
  return wait <= 0 ? "Take it now" : `Again in ${hours(wait)} h`;
}
const due = (p) => p.last + p.hours * 3600 <= seconds();

function draw() {
  color(RED);
  rows(
    "Medicine",
    [
      ...my.pills.map((p) => ({
        text: p.name,
        note: when(p),
        done: !due(p),
      })),
      "+ Add",
    ],
    (i) => {
      const p = my.pills[i];
      if (!p) return add();
      menu(p.name, ["Taken now", "Hours between", "Remove"], (what) => {
        if (what === 0) {
          p.last = seconds();
          alarm(p.name, p.hours * 3600);
        }
        if (what === 1)
          askNumber("Hours between", p.hours, 1, 72, (n) => {
            p.hours = n;
            if (p.last)
              alarm(p.name, Math.max(1, p.last + n * 3600 - seconds()));
          });
        if (what === 2) {
          alarm(p.name, 0);
          my.pills.splice(i, 1);
        }
      });
    },
  );
  refresh(30000);
}

function add() {
  ask("", (name) => {
    if (name)
      askNumber("Hours between", 24, 1, 72, (hours) =>
        my.pills.push({ name, hours, last: 0 }),
      );
  });
}

function onAlarm(name) {
  toast(`Time for ${name}`);
}
