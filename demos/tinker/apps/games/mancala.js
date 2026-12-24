app({
  name: "Mancala",
  about: "Sow seeds round the board and fill your store",
  color: "#975a16",
  icon: [
    "........",
    ".##..##.",
    ".##..##.",
    "........",
    ".##..##.",
    ".##..##.",
    "........",
    "########",
  ],
});

// Pits 0 to 5 are yours and 6 is your store. 7 to 12 are the watch's
// and 13 is its store.
let pits, result;
restart();

function restart() {
  pits = Array(14).fill(3);
  pits[6] = pits[13] = 0;
  result = "";
}

function draw() {
  color(WHITE);
  text(result || "Your pits are below", W / 2, H * 0.14, TINY);
  for (let i = 0; i < 6; i++) {
    const x = W * (0.2 + i * 0.12);
    color("#4a3520");
    circle(x, H * 0.36, W * 0.055);
    color(pits[i] ? ORANGE : "#4a3520");
    button(
      pits[i],
      x - W * 0.055,
      H * 0.56,
      W * 0.11,
      W * 0.11,
      () => play(i),
      TINY,
    );
    color(WHITE);
    text(pits[12 - i], x, H * 0.36, TINY);
  }
  color(GRAY);
  text(`Watch ${pits[13]}`, W * 0.3, H * 0.47, TINY);
  color(ORANGE);
  text(`You ${pits[6]}`, W * 0.7, H * 0.47, TINY);
  color(GRAY);
  text(
    result
      ? "Press a pit for a new game"
      : "End in your store: go again",
    W / 2,
    H * 0.78,
    TINY,
  );
}

// Sows from a pit, and says whether the same side goes again.
function sow(pits, from, store) {
  let seeds = pits[from],
    i = from;
  pits[from] = 0;
  while (seeds > 0) {
    i = (i + 1) % 14;
    if (i === 19 - store) continue;
    pits[i]++;
    seeds--;
  }
  const mine = i !== store && i < store && i >= store - 6;
  if (mine && pits[i] === 1 && pits[12 - i] > 0) {
    pits[store] += 1 + pits[12 - i];
    pits[i] = pits[12 - i] = 0;
  }
  return i === store;
}

function ended() {
  const mine = sum(pits.slice(0, 6)),
    others = sum(pits.slice(7, 13));
  if (mine > 0 && others > 0) return false;
  pits[6] += mine;
  pits[13] += others;
  for (let i = 0; i < 13; i++) if (i !== 6) pits[i] = 0;
  result =
    pits[6] > pits[13]
      ? "You win!"
      : pits[6] < pits[13]
        ? "Watch wins"
        : "A draw";
  return true;
}

function watchPlays() {
  let again = true;
  while (again) {
    let best = -1,
      most = -100;
    for (let i = 7; i < 13; i++) {
      if (!pits[i]) continue;
      const trial = copy(pits),
        goesOn = sow(trial, i, 13),
        worth = trial[13] - pits[13] + (goesOn ? 2 : 0) + i / 100;
      if (worth > most) {
        most = worth;
        best = i;
      }
    }
    again = sow(pits, best, 13);
    if (ended()) return;
  }
}

function play(i) {
  if (result) return restart();
  if (!pits[i]) return;
  if (sow(pits, i, 6)) {
    if (!ended()) toast("Go again");
    return;
  }
  if (!ended()) watchPlays();
}
