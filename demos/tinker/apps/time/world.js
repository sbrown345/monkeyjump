app({
  name: "World",
  about: "What time it is for people far away",
  color: "#3182ce",
  icon: [
    "..####..",
    ".#.##.#.",
    "#.#..#.#",
    "########",
    "#.#..#.#",
    "#.#..#.#",
    ".#.##.#.",
    "..####..",
  ],
});

// Hours from UTC without summer time. [name, hours, whether it has
// summer time as in Europe (1) or the US (2)]
const CITIES = [
  ["London", 0, 1],
  ["Paris", 1, 1],
  ["Athens", 2, 1],
  ["Nairobi", 3, 0],
  ["Dubai", 4, 0],
  ["Delhi", 5.5, 0],
  ["Bangkok", 7, 0],
  ["Singapore", 8, 0],
  ["Tokyo", 9, 0],
  ["Brisbane", 10, 0],
  ["São Paulo", -3, 0],
  ["New York", -5, 2],
  ["Chicago", -6, 2],
  ["Denver", -7, 2],
  ["Los Angeles", -8, 2],
  ["Honolulu", -10, 0],
];
const my = keep({ mine: [0, 11, 8] });

function lastSunday(year, month) {
  const last = dayOf(year, month + 1, 1) - 1;
  return last - dateOf(last).weekday;
}
function sunday(year, month, nth) {
  const first = dayOf(year, month, 1);
  return first + ((7 - dateOf(first).weekday) % 7) + (nth - 1) * 7;
}

function summer(kind) {
  const day = Math.floor(seconds() / 86400),
    { year } = dateOf(day);
  if (kind === 1)
    return day >= lastSunday(year, 3) && day < lastSunday(year, 10);
  return (
    kind === 2 && day >= sunday(year, 3, 2) && day < sunday(year, 11, 1)
  );
}

function draw() {
  const day = Math.floor(seconds() / 86400);
  color(BLUE);
  rows(
    "World",
    [
      ...my.mine.map((i) => {
        const [name, from, kind] = CITIES[i],
          at = seconds() + (from + (summer(kind) ? 1 : 0)) * 3600;
        return {
          text: hours(at % 86400),
          note: `${name}, ${dateText(Math.floor(at / 86400)).slice(0, 3)}`,
        };
      }),
      "+ City",
    ],
    (i) => {
      if (i < my.mine.length)
        return confirm(`Remove ${CITIES[my.mine[i]][0]}?`, () =>
          my.mine.splice(i, 1),
        );
      menu(
        "City",
        CITIES.map((c) => c[0]),
        (c) => {
          if (!my.mine.includes(c)) my.mine.push(c);
        },
      );
    },
  );
  refresh(20000);
}
