app({
  name: "Countdown",
  about: "Days until what you look forward to",
  color: "#d53f8c",
  icon: [
    ".#....#.",
    "########",
    "#......#",
    "#.#..#.#",
    "#..##..#",
    "#..##..#",
    "#.#..#.#",
    "########",
  ],
});

const MONTHS = [
  "January", "February", "March", "April", "May", "June", "July",
  "August", "September", "October", "November", "December",
];
const year = dateOf(today()).year;
const my = keep({
  events: [{ name: "New Year", day: dayOf(year + 1, 1, 1) }],
});

function draw() {
  my.events.sort((a, b) => a.day - b.day);
  const soon = my.events.filter((e) => e.day >= today()),
    at = pages(Math.max(1, soon.length)),
    e = soon[at];
  color(PINK);
  if (!e) card("Countdown", "?", "What do you look forward to?");
  else {
    const days = e.day - today();
    gauge(1 - days / 365);
    card(
      e.name,
      days || "Today!",
      days
        ? `${days === 1 ? "day" : "days"} · ${dateText(e.day)}`
        : dateText(e.day),
    );
  }
  buttons(e ? ["Remove", "Add"] : ["Add"], (i) => {
    if (e && !i)
      confirm(`Remove ${e.name}?`, () => {
        my.events = my.events.filter((x) => x !== e);
      });
    else add();
  });
}

function add() {
  ask("", (name) =>
    menu("Month", MONTHS, (m) =>
      askNumber("Day", 1, 1, 31, (d) => {
        const here = dayOf(year, m + 1, d);
        my.events.push({
          name: name || "Something",
          day: here >= today() ? here : dayOf(year + 1, m + 1, d),
        });
      }),
    ),
  );
}
