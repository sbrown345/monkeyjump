app({
  name: "Dungeon",
  about: "Find the stairs, fight what lives there, go deeper",
  color: "#744210",
  icon: [
    "########",
    "#......#",
    "#.####.#",
    "#.#..#.#",
    "#.#..#.#",
    "#.#....#",
    "#.######",
    "#.......",
  ],
});

const SIDE = 7,
  CELLS = 49;
const WALL = 1,
  STAIRS = 2,
  POTION = 3,
  RAT = 4,
  OGRE = 5,
  HERO = 6;
const COLORS = [
  "#23201c",
  "#5a4a3a",
  TEAL,
  PINK,
  "#8a8f98",
  RED,
  YELLOW,
];
const LABELS = ["", "", ">", "+", "r", "O", "@"];
const my = keep({ deepest: 0 });
let map, at, life, level, said;
restart();

function restart() {
  life = 12;
  level = 1;
  said = "Tap next to you";
  dig();
}

function reachable() {
  const seen = [at],
    todo = [at];
  while (todo.length)
    for (const n of around(todo.pop(), SIDE, CELLS))
      if (map[n] !== WALL && !seen.includes(n)) {
        seen.push(n);
        todo.push(n);
      }
  return seen;
}

function dig() {
  let open = [];
  at = 42;
  while (open.length < 26) {
    map = range(CELLS).map((i) =>
      i !== at && random(100) < 32 ? WALL : 0,
    );
    open = reachable();
  }
  open.shift();
  map[open.pop()] = STAIRS;
  shuffle(open);
  map[open.pop()] = POTION;
  for (let i = 0; i < Math.min(6, 2 + level); i++)
    map[open.pop()] = random(10) < level + 1 ? OGRE : RAT;
}

function draw() {
  if (life <= 0) {
    color(RED);
    card("You died", `Level ${level}`, `Deepest ${my.deepest}`);
    return buttons(["Again"], restart);
  }
  grid(
    map.map((v, i) => (i === at ? HERO : v)),
    SIDE,
    COLORS,
    LABELS,
    go,
  );
  color(life < 5 ? RED : WHITE);
  text(`${life} life · level ${level}`, W / 2, H * 0.08, TINY);
  color(GRAY);
  text(said, W / 2, H * 0.92, TINY);
}

function go(to) {
  if (!around(at, SIDE, CELLS).includes(to)) {
    said = "One step at a time";
    return;
  }
  const there = map[to];
  if (there === WALL) {
    said = "A wall";
    return;
  }
  if (there === RAT || there === OGRE) {
    const hurt = there === RAT ? random(3) : 1 + random(4);
    life -= hurt;
    vibrate(80);
    said = `${there === RAT ? "Rat" : "Ogre"} killed. ${hurt ? `It cost ${hurt}` : "Not a scratch"}`;
    map[to] = 0;
    my.deepest = Math.max(my.deepest, level);
    return;
  }
  if (there === POTION) {
    life = Math.min(20, life + 6);
    said = "You feel better";
  }
  if (there === 0) said = "";
  map[to] = 0;
  at = to;
  if (there !== STAIRS) return;
  level++;
  my.deepest = Math.max(my.deepest, level);
  said = `Down to level ${level}`;
  dig();
}
