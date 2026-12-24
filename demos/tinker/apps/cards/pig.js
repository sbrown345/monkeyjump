app({
  name: "Pig",
  about: "Roll and add up, but a 1 loses the turn. First to 100",
  color: "#ed8ea0",
  icon: [
    ".#....#.",
    "########",
    "#.#..#.#",
    "########",
    "##.##.##",
    "########",
    ".######.",
    ".#....#.",
  ],
});

let mine = 0,
  theirs = 0,
  turn = 0,
  die = 1,
  said = "Roll or keep";

function dice(n, x, y, s) {
  color(WHITE);
  rect(x - s / 2, y - s / 2, s, s, s * 0.18);
  color(BLACK);
  const dots = [
    [4],
    [0, 8],
    [0, 4, 8],
    [0, 2, 6, 8],
    [0, 2, 4, 6, 8],
    [0, 2, 3, 5, 6, 8],
  ][n - 1];
  for (const d of dots)
    circle(
      x + ((d % 3) - 1) * s * 0.27,
      y + (Math.floor(d / 3) - 1) * s * 0.27,
      s * 0.09,
    );
}

function draw() {
  color(GRAY);
  text(`You ${mine} : ${theirs} Watch`, W / 2, H * 0.14, SMALL);
  dice(die, W / 2, H * 0.36, W * 0.22);
  color(WHITE);
  text(turn ? `+${turn}` : "", W * 0.78, H * 0.36, LARGE);
  text(said, W / 2, H * 0.6, TINY);
  color(PINK);
  buttons(over() ? ["Again"] : ["Keep", "Roll"], (i) => {
    if (over()) {
      mine = theirs = turn = 0;
      said = "Roll or keep";
      return;
    }
    if (i) return roll();
    if (!turn) return;
    mine += turn;
    turn = 0;
    if (over()) {
      said = "You win!";
      vibrate(300);
    } else watchPlays();
  });
}

const over = () => mine >= 100 || theirs >= 100;

function roll() {
  die = 1 + random(6);
  if (die > 1) {
    turn += die;
    said = "Roll or keep";
    return;
  }
  turn = 0;
  vibrate(200);
  watchPlays();
}

// Holding at 20 is close to the best way to play.
function watchPlays() {
  let got = 0;
  while (got < 20 && theirs + got < 100) {
    const n = 1 + random(6);
    if (n === 1) {
      said = "The watch rolled a 1";
      return;
    }
    got += n;
  }
  theirs += got;
  said = theirs >= 100 ? "The watch wins" : `The watch made ${got}`;
}
