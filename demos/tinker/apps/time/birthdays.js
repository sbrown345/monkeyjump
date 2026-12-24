app({
  name: "Birthdays",
  about: "Whose birthday is next, and how old they get",
  color: "#ed64a6",
  icon: [
    "..#..#..",
    "..#..#..",
    "########",
    "#......#",
    "########",
    "########",
    "########",
    "........",
  ],
});

const MONTHS = [
  "January", "February", "March", "April", "May", "June", "July",
  "August", "September", "October", "November", "December",
];
const my = keep({
  people: [
    { name: "Ada Lovelace", d: 10, m: 12, y: 1815 },
    { name: "Alan Turing", d: 23, m: 6, y: 1912 },
  ],
});

// Days until the next one, and the age then.
function next(p) {
  const { year } = dateOf(today()),
    here = dayOf(year, p.m, p.d),
    turn = here < today() ? year + 1 : year;
  return { wait: dayOf(turn, p.m, p.d) - today(), age: turn - p.y };
}

function draw() {
  my.people.sort((a, b) => next(a).wait - next(b).wait);
  color(PINK);
  rows(
    "Birthdays",
    [
      ...my.people.map((p) => {
        const { wait, age } = next(p);
        return {
          text: p.name,
          note: `${wait === 0 ? "Today!" : wait === 1 ? "Tomorrow" : `In ${wait} days`}, ${age}`,
        };
      }),
      "+ Add",
    ],
    (i) => {
      const p = my.people[i];
      if (!p) return add();
      confirm(`Remove ${p.name}?`, () => my.people.splice(i, 1));
    },
  );
}

function add() {
  ask("", (name) => {
    if (name)
      menu("Month", MONTHS, (m) =>
        askNumber("Day", 1, 1, 31, (d) =>
          askNumber("Year", 1990, 1900, dateOf(today()).year, (y) =>
            my.people.push({ name, d, m: m + 1, y }),
          ),
        ),
      );
  });
}
