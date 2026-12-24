app({
  name: "Score",
  about: "Two sides, two big buttons. For any game",
  color: "#4d9fff",
  icon: [
    "###..###",
    "#.#....#",
    "#.#..###",
    "#.#..#..",
    "###..###",
    "........",
    "########",
    "########",
  ],
});

const my = keep({ home: 0, away: 0, log: [] });

function add(who, by) {
  if (by > 0) my.log = [...my.log, who].slice(-30);
  if (who) my.away = Math.max(0, my.away + by);
  else my.home = Math.max(0, my.home + by);
  vibrate(40);
}

function draw() {
  color("#1d4e89");
  rect(0, 0, W / 2 - 2, H);
  color("#8c2f39");
  rect(W / 2 + 2, 0, W / 2, H);
  color(WHITE);
  text(my.home, W * 0.27, H * 0.45, HUGE);
  text(my.away, W * 0.73, H * 0.45, HUGE);
  text("Home", W * 0.3, H * 0.24, TINY);
  text("Away", W * 0.7, H * 0.24, TINY);
  color(BLACK);
  button("Undo", W * 0.37, H * 0.78, W * 0.26, H * 0.12, undo, TINY);
}

function undo() {
  if (my.log.length) add(my.log.pop(), -1);
}
function onTap(x) {
  add(x < W / 2 ? 0 : 1, 1);
}
function onButton(name) {
  if (name === "up") add(0, 1);
  else if (name === "down") add(1, 1);
  else undo();
}
function onMenu() {
  menu("Score", ["Start from 0"], () => {
    my.home = my.away = 0;
    my.log = [];
  });
}
