app({
  name: "Weight",
  about: "Write down your weight and see which way it goes",
  color: "#81e6d9",
  icon: [
    "########",
    "#......#",
    "#.####.#",
    "#.#..#.#",
    "#..##..#",
    "#......#",
    "#......#",
    "########",
  ],
});

const my = keep({ log: [], goal: 70 });

function draw() {
  color(TEAL);
  const { log } = my,
    last = log[log.length - 1],
    values = log.map((e) => e.kg),
    first = log[0];
  if (pages(2) === 1 && log.length) {
    text(
      `${Math.min(...values).toFixed(1)} to ${Math.max(...values).toFixed(1)} kg`,
      W / 2,
      H * 0.18,
      SMALL,
    );
    color(WHITE);
    plot(values, W * 0.16, H * 0.32, W * 0.68, H * 0.36);
    color(GRAY);
    return text(`since ${dateText(first.day)}`, W / 2, H * 0.8, TINY);
  }
  const change = log.length > 1 ? last.kg - log[log.length - 2].kg : 0;
  card(
    "Weight",
    last ? last.kg.toFixed(1) : "-",
    last
      ? `${change > 0 ? "+" : ""}${change.toFixed(1)} kg, goal ${my.goal}`
      : "Nothing yet",
  );
  buttons(["Goal", "Add"], (i) => {
    if (!i)
      return askNumber("Goal in kg", my.goal, 30, 200, (n) => {
        my.goal = n;
      });
    askNumber(
      "Weight in kg",
      last ? last.kg : 70.5,
      30,
      250,
      (kg) => {
        if (last && last.day === today()) log.pop();
        log.push({ day: today(), kg: Number(kg) });
        my.log = log.slice(-60);
      },
      0.1,
    );
  });
}
