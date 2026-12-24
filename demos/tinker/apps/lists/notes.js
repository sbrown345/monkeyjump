app({
  name: "Notes",
  about: "Short notes, typed on the watch",
  color: "#f2a33a",
  icon: [
    "##########",
    "#........#",
    "#.######.#",
    "#........#",
    "#.######.#",
    "#........#",
    "#.####...#",
    "#........#",
    "##########",
  ],
});

const my = keep({ notes: ["Tap to change me"] });

function draw() {
  color("#f2a33a");
  rows("Notes", ["+ New note", ...my.notes], (i) =>
    i
      ? open(i - 1)
      : ask("", (text) => {
          if (text.trim()) my.notes.unshift(text);
        }),
  );
}

function open(i) {
  screen(() => {
    paragraph(
      my.notes[i] ?? "",
      W * 0.15,
      H * 0.12,
      W * 0.7,
      H * 0.55,
      MEDIUM,
    );
    color("#f2a33a");
    buttons(["Delete", "Edit"], (edit) => {
      if (edit)
        return ask(my.notes[i], (text) => {
          my.notes[i] = text;
        });
      my.notes.splice(i, 1);
      back();
    });
  });
}
