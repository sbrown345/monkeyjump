app({
  name: "Knitting",
  about: "Counts rows, and tells you when the pattern repeats",
  color: "#d53f8c",
  icon: [
    "#......#",
    ".#....#.",
    "..#..#..",
    "...##...",
    ".######.",
    "########",
    "########",
    ".######.",
  ],
});

const my = keep({ row: 0, pattern: 8, goal: 100 });

function draw() {
  color(PINK);
  gauge(my.row / my.goal);
  card(
    `Row ${(my.row % my.pattern) + 1} of ${my.pattern}`,
    my.row,
    `${Math.floor(my.row / my.pattern)} repeats, ${Math.max(0, my.goal - my.row)} rows to go`,
  );
  buttons(["-", "+"], (i) => {
    my.row = Math.max(0, my.row + (i ? 1 : -1));
    vibrate(i && my.row % my.pattern === 0 ? 400 : 30);
  });
}

function onMenu() {
  menu(
    "Knitting",
    ["Rows in a repeat", "Rows in all", "Start again"],
    (i) => {
      if (i === 0)
        askNumber("Rows in a repeat", my.pattern, 1, 200, (n) => {
          my.pattern = n;
        });
      if (i === 1)
        askNumber("Rows in all", my.goal, 1, 2000, (n) => {
          my.goal = n;
        });
      if (i === 2)
        confirm("Start from row 0?", () => {
          my.row = 0;
        });
    },
  );
}
