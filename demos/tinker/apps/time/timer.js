app({
  name: "Timer",
  about: "Counts down and buzzes, also after you close it",
  color: "#2f9e8f",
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

const my = keep({ minutes: 5 });

function draw() {
  const left = alarmLeft("timer");
  color(TEAL);
  gauge(left === null ? 0 : left / (my.minutes * 60));
  card(
    "Timer",
    duration(left ?? my.minutes * 60),
    left === null ? "" : "Running",
  );
  buttons(left === null ? ["Set", "Start"] : ["Stop"], (i) => {
    if (left !== null) alarm("timer", 0);
    else if (i) alarm("timer", my.minutes * 60);
    else
      askNumber("Minutes", my.minutes, 1, 180, (n) => {
        my.minutes = n;
      });
  });
  if (left !== null) refresh(1000);
}

function onAlarm() {
  toast("Time's up");
}

function onMenu() {
  const PRESETS = [
    ["Soft egg", 5],
    ["Hard egg", 10],
    ["Green tea", 2],
    ["Black tea", 4],
    ["Pasta", 9],
    ["Pizza", 12],
    ["Nap", 20],
  ];
  menu(
    "Timer for",
    PRESETS.map((p) => p[0]),
    (i) => {
      my.minutes = PRESETS[i][1];
      alarm("timer", my.minutes * 60);
    },
  );
}
