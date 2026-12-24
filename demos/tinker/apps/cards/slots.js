app({
  name: "Slots",
  about: "Three wheels and no real money",
  color: "#b83280",
  icon: [
    "########",
    "#..#..##",
    "#..#..##",
    "########",
    "#.##.#.#",
    "########",
    "########",
    "........",
  ],
});

const SIGNS = [
  ["Cherry", RED, ["...##.", "..#.#.", ".#...#", "##..##", "##..##"]],
  ["Bell", YELLOW, ["..##..", ".####.", ".####.", "######", "..##.."]],
  ["Leaf", GREEN, [".##.##", "######", ".####.", "######", "..##.."]],
  ["Gem", TEAL, [".####.", "######", ".####.", "..##..", "..##.."]],
  ["Seven", PINK, ["######", "....##", "...##.", "..##..", "..##.."]],
];
const my = keep({ chips: 50 });
let wheels = [0, 1, 2],
  turning = 0,
  said = "Three alike win";

function draw() {
  color(YELLOW);
  text(`${my.chips} chips`, W / 2, H * 0.15, SMALL);
  wheels.forEach((s, i) => {
    color("#262a33");
    rect(W * (0.145 + i * 0.245), H * 0.27, W * 0.22, H * 0.27, 12);
    color(SIGNS[s][1]);
    pixels(SIGNS[s][2], W * (0.255 + i * 0.245), H * 0.405, W * 0.028);
  });
  color(WHITE);
  text(said, W / 2, H * 0.62, SMALL);
  color(PINK);
  buttons(["Pull"], pull);
}

function pull() {
  if (turning) return;
  if (my.chips < 1) my.chips = 50;
  my.chips--;
  said = "";
  let left = 14;
  turning = setInterval(() => {
    left--;
    for (let i = 0; i < 3; i++)
      if (left > (2 - i) * 4) wheels[i] = random(SIGNS.length);
    if (left > 0) return;
    clearInterval(turning);
    turning = 0;
    const [a, b, c] = wheels,
      won =
        a === b && b === c
          ? 10 + a * 5
          : a === b || b === c || a === c
            ? 2
            : 0;
    my.chips += won;
    said =
      won > 2
        ? `Three ${SIGNS[a][0]}s! +${won}`
        : won
          ? "A pair: +2"
          : "Nothing";
    if (won > 2) beep(2);
  }, 90);
}
