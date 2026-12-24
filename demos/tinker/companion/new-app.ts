export const NEW_APP = `app({
  name: "Dice",
  about: "Rolls a die, and remembers how often",
  color: "#e4572e",
  icon: [
    "########",
    "#......#",
    "#.#....#",
    "#......#",
    "#....#.#",
    "#......#",
    "########",
  ],
});

const my = keep({ value: 1, rolls: 0 });

function draw() {
  color(ORANGE);
  card("Dice", my.value, \`\${my.rolls} rolls\`);
  buttons(["Roll"], () => {
    my.value = random(6) + 1;
    my.rolls++;
    vibrate(50);
  });
}
`;
