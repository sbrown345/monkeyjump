app({
  name: "Daily",
  about:
    "One path puzzle a day: press 1 to 16 in order, only stepping to a neighbour",
  color: "#b83280",
  icon: [
    "########",
    "#......#",
    "########",
    "#.##.#.#",
    "#......#",
    "#.#.##.#",
    "#......#",
    "########",
  ],
});

const my = keep({ day: 0, streak: 0, last: 0 });
let path, given, trail;
make(today());

// The same puzzle all day. It starts from a plain path through all 16
// cells, and bends one end back into it many times.
function make(day) {
  seed(day);
  path = [0, 1, 2, 3, 7, 6, 5, 4, 8, 9, 10, 11, 15, 14, 13, 12];
  for (let i = 0; i < 50; i++) {
    if (random(2)) path.reverse();
    const cut = path.indexOf(pick(around(path[15], 4, 16))) + 1;
    path = [...path.slice(0, cut), ...path.slice(cut).reverse()];
  }
  given = [0, 15, ...shuffle(range(14).map((i) => i + 1)).slice(0, 4)];
  trail = [path[0]];
  my.day = day;
  seed(seconds());
}

function draw() {
  const cells = range(16).map((c) => {
    const step = trail.indexOf(c),
      n = path.indexOf(c);
    return step >= 0
      ? [2, step + 1]
      : given.includes(n)
        ? [1, n + 1]
        : 0;
  });
  grid(cells, 4, ["#2a2d35", "#6b3a5b", PINK], null, press);
  color(WHITE);
  text(
    trail.length === 16 ? "Done for today" : dateText(my.day),
    W / 2,
    H * 0.09,
    TINY,
  );
  color(GRAY);
  text(
    trail.length < 3 ? "Visit all 16" : `${my.streak} days in a row`,
    W / 2,
    H * 0.91,
    TINY,
  );
}

// Any path that passes the given numbers in their turn is right.
function press(c) {
  if (my.day !== today()) return make(today());
  if (trail.length === 16) return;
  const step = trail.indexOf(c),
    last = trail[trail.length - 1],
    next = trail.length;
  if (step >= 0) {
    trail = trail.slice(0, Math.max(1, step));
    return;
  }
  if (!around(last, 4, 16).includes(c)) return vibrate(40);
  if (
    given.includes(next)
      ? path[next] !== c
      : given.includes(path.indexOf(c))
  )
    return toast(`${next + 1} isn't there`);
  trail.push(c);
  if (trail.length < 16 || my.last === my.day) return;
  my.streak = my.last === my.day - 1 ? my.streak + 1 : 1;
  my.last = my.day;
  beep(2);
}
