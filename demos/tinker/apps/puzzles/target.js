app({
  name: "Target",
  about: "Pick the numbers that add up to the target",
  color: "#dd6b20",
  icon: [
    "..####..",
    ".#....#.",
    "#..##..#",
    "#.#..#.#",
    "#.#..#.#",
    "#..##..#",
    ".#....#.",
    "..####..",
  ],
});

const my = keep({ solved: 0 });
let numbers, chosen, goal;
make();

function make() {
  numbers = range(9).map(() => 2 + random(18));
  chosen = Array(9).fill(false);
  goal = sum(shuffle(copy(numbers)).slice(0, 3 + random(2)));
}

const total = () => sum(numbers.filter((n, i) => chosen[i]));

function draw() {
  grid(
    numbers.map((n, i) => [chosen[i] ? 1 : 0, n]),
    3,
    ["#2a2d35", ORANGE],
    null,
    press,
  );
  color(total() > goal ? RED : ORANGE);
  text(`${total()} of ${goal}`, W / 2, H * 0.1, SMALL);
  color(GRAY);
  text(`${my.solved} solved`, W / 2, H * 0.9, TINY);
}

function press(i) {
  if (total() === goal) return;
  chosen[i] = !chosen[i];
  if (total() !== goal) return;
  my.solved++;
  vibrate(200);
  toast("Yes!");
  setTimeout(make, 1000);
}
