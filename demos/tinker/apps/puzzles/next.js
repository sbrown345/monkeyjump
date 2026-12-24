app({
  name: "Next",
  about: "What comes next in the row?",
  color: "#667eea",
  icon: [
    "#.......",
    "#.......",
    "#..#....",
    "#..#....",
    "#..#..#.",
    "#..#..#.",
    "#..#..#.",
    "#..#..#.",
  ],
});

const my = keep({ streak: 0, best: 0 });
let row, options, answer;
make();

function make() {
  const a = 1 + random(9),
    b = 2 + random(7),
    kind = random(5);
  let next;
  if (kind === 0) next = (v) => v[v.length - 1] + b;
  else if (kind === 1) next = (v) => v[v.length - 1] * 2;
  else if (kind === 2) next = (v) => v[v.length - 1] + v[v.length - 2];
  else if (kind === 3) next = (v) => v[v.length - 1] + v.length + b;
  else next = (v) => v[v.length - 2] + b;
  row = [a, a + b];
  if (kind === 1) row[1] = a * 2;
  while (row.length < 5) row.push(next(row));
  answer = next(row);
  const others = shuffle(
    [1, -1, 2, -2, b, -b, 10].filter((d) => d !== 0),
  );
  options = [answer];
  for (const d of others)
    if (options.length < 4 && !options.includes(answer + d))
      options.push(answer + d);
  shuffle(options);
}

function draw() {
  color("#667eea");
  choices(
    `${row.join(" ")} ?\n${my.streak} in a row, best ${my.best}`,
    options,
    (i) => {
      if (options[i] === answer) {
        my.streak++;
        my.best = Math.max(my.best, my.streak);
        vibrate(60);
      } else {
        my.streak = 0;
        toast(`It was ${answer}`);
      }
      make();
    },
  );
}
