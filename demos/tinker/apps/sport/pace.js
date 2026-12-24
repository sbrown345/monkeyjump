app({
  name: "Pace",
  about: "What a pace means for 5 km, 10 km, a half and a marathon",
  color: "#5a67d8",
  icon: [
    ".....##.",
    ".....##.",
    "..####..",
    ".#.##...",
    "...###..",
    "..#..#..",
    ".#...##.",
    "#.......",
  ],
});

const RACES = [
  ["5 km", 5],
  ["10 km", 10],
  ["Half marathon", 21.0975],
  ["Marathon", 42.195],
];
const my = keep({ pace: 330, race: 1 });

function draw() {
  color(BLUE);
  if (pages(2) === 1)
    return rows(
      `${duration(my.pace)} per km`,
      RACES.map(([name, km]) => ({
        text: duration(Math.round(km * my.pace)),
        note: name,
      })),
      (i) => {
        const [name, km] = RACES[i];
        askNumber(
          `${name} in minutes`,
          Math.round((km * my.pace) / 60),
          10,
          480,
          (m) => {
            my.pace = Math.round((m * 60) / km);
          },
        );
      },
    );
  card(
    "Pace per km",
    duration(my.pace),
    `${(3600 / my.pace).toFixed(1)} km/h · 10 km ${duration(my.pace * 10)}`,
  );
  buttons(["-5 s", "+5 s"], (i) => {
    my.pace = clamp(my.pace + (i ? 5 : -5), 120, 900);
  });
}
