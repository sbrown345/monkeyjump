app({
  name: "Water",
  about: "Counts glasses against a goal, and shows the last days",
  color: "#2ed3c6",
  icon: [
    "#......#",
    "#......#",
    "########",
    ".######.",
    ".######.",
    ".######.",
    ".######.",
    "..####..",
  ],
});

const my = keep({ goal: 8, day: 0, log: [] });
// log[0] is today. Days that nobody opened the app stay 0.
if (my.day !== today()) {
  for (let i = my.day ? Math.min(14, today() - my.day) : 1; i > 0; i--)
    my.log.unshift(0);
  my.log = my.log.slice(0, 14);
  my.day = today();
}

function draw() {
  color(TEAL);
  if (pages(2) === 1) {
    text("Last two weeks", W / 2, H * 0.17, SMALL);
    return bars(
      copy(my.log).reverse(),
      W * 0.15,
      H * 0.3,
      W * 0.7,
      H * 0.42,
      my.goal,
    );
  }
  gauge(my.log[0] / my.goal);
  card(
    "Water",
    my.log[0],
    my.log[0] >= my.goal ? "Goal reached!" : `of ${my.goal} glasses`,
  );
  buttons(["-", "+"], (i) => {
    my.log[0] = Math.max(0, my.log[0] + (i ? 1 : -1));
    if (i && my.log[0] === my.goal) {
      vibrate(300);
      beep(2);
    }
  });
}

function onMenu() {
  askNumber("Glasses a day", my.goal, 1, 20, (n) => {
    my.goal = n;
  });
}
