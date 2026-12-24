app({
  name: "Fifteen",
  about: "Slide the tiles into order",
  color: "#3182ce",
  icon: [
    "##.##.##",
    "##.##.##",
    "........",
    "##.##.##",
    "##.##.##",
    "........",
    "##.##...",
    "##.##...",
  ],
});

const my = keep({ best: 0, tiles: [], moves: 0 });
if (!my.tiles.length) mix();

function mix() {
  my.tiles = [...range(16).slice(1), 0];
  my.moves = 0;
  let last = -1;
  for (let i = 0; i < 120; i++) {
    const gap = my.tiles.indexOf(0),
      to = pick(around(gap, 4, 16).filter((c) => c !== last));
    last = gap;
    my.tiles[gap] = my.tiles[to];
    my.tiles[to] = 0;
  }
}

const solved = () => my.tiles.every((t, i) => t === (i + 1) % 16);

function draw() {
  grid(
    my.tiles,
    4,
    [BLACK, ...Array(15).fill(BLUE)],
    ["", ...range(16).slice(1)],
    move,
  );
  color(WHITE);
  text(
    solved() ? "Solved!" : `${my.moves} moves`,
    W / 2,
    H * 0.09,
    SMALL,
  );
  color(GRAY);
  text(my.best ? `Best ${my.best}` : "", W / 2, H * 0.91, TINY);
}

function move(i) {
  if (solved()) return mix();
  const gap = my.tiles.indexOf(0),
    step =
      i === gap
        ? 0
        : Math.floor(i / 4) === Math.floor(gap / 4)
          ? i > gap
            ? 1
            : -1
          : i % 4 === gap % 4
            ? i > gap
              ? 4
              : -4
            : 0;
  if (!step) return;
  for (let c = gap; c !== i; c += step) {
    my.tiles[c] = my.tiles[c + step];
    my.moves++;
  }
  my.tiles[i] = 0;
  if (!solved()) return;
  vibrate(300);
  if (!my.best || my.moves < my.best) my.best = my.moves;
}

function onMenu() {
  menu("Fifteen", ["Mix again"], mix);
}
