app({
  name: "Nim",
  about: "Take 1 to 3 sticks. Whoever takes the last one loses",
  color: "#805ad5",
  icon: [
    "#.#.#.#.",
    "#.#.#.#.",
    "#.#.#.#.",
    "#.#.#.#.",
    "#.#.#.#.",
    "#.#.#.#.",
    "#.#.#.#.",
    "#.#.#.#.",
  ],
});

const my = keep({ wins: 0 });
// From these the first player can win, by always leaving 1 more than a
// multiple of 4.
const some = () => 18 + random(3);
let sticks = some();
let said = "Take 1, 2 or 3";

function draw() {
  color(PURPLE);
  for (let i = 0; i < sticks; i++)
    rect(
      W / 2 + ((i % 11) - Math.min(sticks, 11) / 2) * W * 0.06,
      H * (i < 11 ? 0.2 : 0.38),
      W * 0.025,
      H * 0.15,
      3,
    );
  color(WHITE);
  text(said, W / 2, H * 0.63, SMALL);
  color(GRAY);
  text(`${sticks} left · won ${my.wins}`, W / 2, H * 0.13, TINY);
  color(PURPLE);
  buttons(
    sticks > 0
      ? ["1", "2", "3"].slice(0, Math.min(3, sticks))
      : ["Again"],
    (i) => take(i + 1),
  );
}

function take(n) {
  if (sticks <= 0) {
    sticks = some();
    said = "Take 1, 2 or 3";
    return;
  }
  sticks -= n;
  if (sticks <= 0) {
    said = "You took the last one";
    return;
  }
  const reply = Math.min(sticks, (sticks + 3) % 4 || random(3) + 1);
  sticks -= reply;
  said = `The watch took ${reply}`;
  if (sticks <= 0) {
    said = "You win!";
    my.wins++;
    vibrate(200);
  }
}
