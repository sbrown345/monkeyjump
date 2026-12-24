app({
  name: "Plants",
  about: "Which plants are thirsty today",
  color: "#48bb78",
  icon: [
    "...##...",
    ".#.##.#.",
    "###..###",
    ".######.",
    "...##...",
    "..####..",
    "..####..",
    "..####..",
  ],
});

const my = keep({
  plants: [
    { name: "Fern", days: 3, last: today() - 3 },
    { name: "Cactus", days: 21, last: today() },
    { name: "Basil", days: 1, last: today() },
  ],
});

const wait = (p) => p.last + p.days - today();

function draw() {
  my.plants.sort((a, b) => wait(a) - wait(b));
  color(GREEN);
  rows(
    "Plants",
    [
      ...my.plants.map((p) => ({
        text: p.name,
        done: wait(p) > 0,
        note:
          wait(p) > 0
            ? wait(p) === 1
              ? "Tomorrow"
              : `In ${wait(p)} days`
            : wait(p) < 0
              ? `${-wait(p)} ${wait(p) === -1 ? "day" : "days"} late`
              : "Water today",
        color: wait(p) <= 0 ? BLUE : WHITE,
      })),
      "+ Plant",
    ],
    (i) => {
      const p = my.plants[i];
      if (!p)
        return ask("", (name) => {
          if (name)
            askNumber("Every how many days", 7, 1, 60, (days) =>
              my.plants.push({ name, days, last: today() - days }),
            );
        });
      menu(p.name, ["Watered", "How often", "Remove"], (k) => {
        if (k === 0) {
          p.last = today();
          vibrate(60);
        }
        if (k === 1)
          askNumber("Every how many days", p.days, 1, 60, (n) => {
            p.days = n;
          });
        if (k === 2) my.plants = my.plants.filter((x) => x !== p);
      });
    },
  );
}
