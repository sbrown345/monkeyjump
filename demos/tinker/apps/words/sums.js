app({
  name: "Sums",
  about: "As many sums as you can in a minute",
  color: "#48bb78",
  icon: [
    "..#.....",
    "..#.....",
    "#####...",
    "..#.....",
    "..#.....",
    "....####",
    "........",
    "....####",
  ],
});

const my = keep({ best: 0, level: 0 });
let ends = 0,
  score = 0,
  asked = "",
  answer = 0,
  options = [];

function next() {
  const most = [10, 20, 50][my.level],
    kind = random(my.level + 2),
    a = 2 + random(most),
    b = 2 + random(most);
  if (kind === 0) {
    asked = `${a} + ${b}`;
    answer = a + b;
  } else if (kind === 1) {
    asked = `${a + b} - ${b}`;
    answer = a;
  } else {
    const c = 2 + random(11);
    asked = `${(a % 12) + 1} × ${c}`;
    answer = ((a % 12) + 1) * c;
  }
  options = [answer];
  while (options.length < 4) {
    const v = answer + pick([-10, -3, -2, -1, 1, 2, 3, 10]);
    if (v >= 0 && !options.includes(v)) options.push(v);
  }
  shuffle(options);
}

function begin() {
  score = 0;
  ends = now() + 60000;
  next();
  setTimeout(() => {
    my.best = Math.max(my.best, score);
    vibrate(400);
  }, 60000);
}

function draw() {
  color(GREEN);
  const left = Math.ceil((ends - now()) / 1000);
  if (left <= 0) {
    card(
      "Sums",
      score,
      `Best ${my.best} · ${["easy", "medium", "hard"][my.level]}`,
    );
    return buttons(["Level", "Start"], (i) => {
      if (i) begin();
      else my.level = (my.level + 1) % 3;
    });
  }
  choices(`${asked}\n${score} right, ${left} s`, options, (i) => {
    if (options[i] === answer) score++;
    else vibrate(150);
    next();
  });
  refresh(1000);
}
