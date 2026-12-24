app({
  name: "Steps",
  about: "Today's steps against your goal, and the week before",
  color: "#4299e1",
  icon: [
    ".##.....",
    ".###....",
    ".###.##.",
    "..#..###",
    ".....###",
    ".##...#.",
    ".##.....",
    ".....##.",
  ],
});

function draw() {
  const { steps, goal, calories, floors, distance, week } = activity(),
    page = pages(3);
  color(steps >= goal ? GREEN : BLUE);
  if (page === 0) {
    gauge(steps / goal);
    card(
      "Steps",
      steps,
      steps >= goal ? "Goal reached!" : `${goal - steps} to go`,
    );
  } else if (page === 1) {
    text("The last days", W / 2, H * 0.17, SMALL);
    bars([...week, steps], W * 0.18, H * 0.3, W * 0.64, H * 0.4);
    color(GRAY);
    if (week.length)
      text(
        `${Math.round(sum(week) / week.length)} a day`,
        W / 2,
        H * 0.8,
        TINY,
      );
  } else {
    [
      ["Distance", `${((distance ?? 0) / 1000).toFixed(1)} km`],
      ["Calories", calories ?? "-"],
      ["Floors", floors ?? "-"],
    ].forEach(([name, value], i) => {
      color(GRAY);
      text(name, W / 2, H * (0.2 + i * 0.23), TINY);
      color(WHITE);
      text(value, W / 2, H * (0.29 + i * 0.23), MEDIUM);
    });
  }
  refresh(5000);
}
