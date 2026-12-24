app({
  name: "Hanoi",
  about: "Move the tower. A big disc never goes on a small one",
  color: "#c05621",
  icon: [
    "...#....",
    "...#....",
    "..###...",
    "..###...",
    ".#####..",
    ".#####..",
    "#######.",
    "########",
  ],
});

const COLORS = [RED, ORANGE, YELLOW, GREEN, BLUE, PURPLE];
const my = keep({ discs: 3 });
let towers, from, moves;
restart();

function restart() {
  towers = [range(my.discs).reverse(), [], []];
  from = -1;
  moves = 0;
}

function draw() {
  color(WHITE);
  text(`${moves} of ${(1 << my.discs) - 1}`, W / 2, H * 0.14, SMALL);
  for (let t = 0; t < 3; t++) {
    const x = W * (0.22 + t * 0.28);
    color(t === from ? "#3a3f4a" : "#1c1f25");
    button("", x - W * 0.13, H * 0.26, W * 0.26, H * 0.48, () =>
      press(t),
    );
    color("#6b7078");
    rect(x - 2, H * 0.34, 4, H * 0.38);
    towers[t].forEach((disc, i) => {
      const w = W * (0.06 + 0.032 * disc);
      color(COLORS[disc]);
      rect(
        x - w / 2,
        H * (0.68 - i * 0.055) -
          (t === from && i === towers[t].length - 1 ? H * 0.05 : 0),
        w,
        H * 0.045,
        4,
      );
    });
  }
}

function press(t) {
  if (from < 0) {
    if (towers[t].length) from = t;
    return;
  }
  const top = towers[from][towers[from].length - 1],
    under = towers[t][towers[t].length - 1];
  if (t !== from) {
    if (under !== null && under < top) toast("Too big for there");
    else {
      towers[t].push(towers[from].pop());
      moves++;
    }
  }
  from = -1;
  if (towers[2].length < my.discs) return;
  toast(moves === (1 << my.discs) - 1 ? "Perfect!" : "Done!");
  my.discs = Math.min(6, my.discs + 1);
  restart();
}

function onMenu() {
  menu("Discs", [3, 4, 5, 6], (i) => {
    my.discs = i + 3;
    restart();
  });
}
