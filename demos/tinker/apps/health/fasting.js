app({
  name: "Fasting",
  about: "How long since you ate, and when your window opens",
  color: "#ed8936",
  icon: [
    "#.#.##..",
    "#.#.###.",
    "#.#.###.",
    "###.###.",
    ".#..##..",
    ".#...#..",
    ".#...#..",
    ".#...#..",
  ],
});

const my = keep({ since: 0, hours: 16, best: 0 });

function draw() {
  const gone = my.since ? seconds() - my.since : 0,
    goal = my.hours * 3600;
  color(ORANGE);
  gauge(gone / goal);
  if (!my.since) {
    card(
      "Fasting",
      `${my.hours} h`,
      my.best ? `Longest ${hours(my.best)}` : "Start after a meal",
    );
    return buttons(["Goal", "Start"], (i) => {
      if (i) {
        my.since = seconds();
        alarm("goal", goal);
      } else
        askNumber("Hours", my.hours, 8, 48, (n) => {
          my.hours = n;
        });
    });
  }
  card(
    gone >= goal ? "Goal reached" : "Not eating",
    hours(gone),
    gone >= goal
      ? `${hours(gone - goal)} over`
      : `${hours(goal - gone)} to go`,
  );
  buttons(["Eat"], () =>
    confirm("End the fast?", () => {
      my.best = Math.max(my.best, seconds() - my.since);
      my.since = 0;
      alarm("goal", 0);
    }),
  );
  refresh(20000);
}

function onAlarm() {
  toast("Fast complete");
}
