app({
  name: "Gym",
  about: "Counts sets, keeps the weights, and times the rest",
  color: "#e53e3e",
  icon: [
    "........",
    ".#....#.",
    "##....##",
    "########",
    "########",
    "##....##",
    ".#....#.",
    "........",
  ],
});

const my = keep({
  rest: 90,
  moves: [
    { name: "Squat", kg: 60, sets: 0 },
    { name: "Bench press", kg: 40, sets: 0 },
    { name: "Row", kg: 40, sets: 0 },
    { name: "Shoulder press", kg: 25, sets: 0 },
  ],
  day: 0,
});
if (my.day !== today()) {
  my.day = today();
  for (const m of my.moves) m.sets = 0;
}

function draw() {
  color(RED);
  rows(
    "Gym",
    [
      ...my.moves.map((m) => ({
        text: m.name,
        note: `${m.kg} kg · ${m.sets} sets`,
      })),
      "+ Exercise",
    ],
    (i) => {
      if (my.moves[i]) return screen(() => move(my.moves[i]));
      ask("", (name) => {
        if (name) my.moves.push({ name, kg: 20, sets: 0 });
      });
    },
  );
}

function move(m) {
  const left = alarmLeft("rest");
  color(left === null ? RED : BLUE);
  if (left !== null) {
    gauge(left / my.rest);
    card("Rest", duration(left), `${m.sets} sets of ${m.name}`);
    buttons(["Skip"], () => alarm("rest", 0));
    return refresh(1000);
  }
  card(
    m.name,
    `${m.kg} kg`,
    `${m.sets} ${m.sets === 1 ? "set" : "sets"} done`,
  );
  buttons(["Weight", "Set done"], (i) => {
    if (i) {
      m.sets++;
      alarm("rest", my.rest);
    } else
      askNumber(
        "Weight in kg",
        m.kg,
        0,
        400,
        (kg) => {
          m.kg = kg;
        },
        2.5,
      );
  });
}

function onAlarm() {
  toast("Next set");
}

function onMenu() {
  menu("Gym", ["Rest time", "Remove an exercise"], (i) => {
    if (i === 0)
      askNumber(
        "Rest in seconds",
        my.rest,
        10,
        600,
        (n) => {
          my.rest = n;
        },
        10,
      );
    else
      menu(
        "Which?",
        my.moves.map((m) => m.name),
        (k) => my.moves.splice(k, 1),
      );
  });
}
