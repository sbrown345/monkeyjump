app({
  name: "My car",
  about: "Remembers where you parked and points back to it",
  color: "#4d9fff",
  icon: [
    "........",
    "..####..",
    ".#.#..#.",
    "########",
    "########",
    "#.####.#",
    ".#....#.",
    "........",
  ],
});

const my = keep({ spot: null, at: 0, note: "" });

function draw() {
  const here = place();
  color(BLUE);
  if (!my.spot) {
    card(
      "My car",
      here ? "Ready" : "…",
      here ? "Stand next to it" : "Looking for GPS",
    );
    if (here)
      buttons(["Park here"], () => {
        my.spot = here;
        my.at = seconds();
        my.note = "";
        vibrate(100);
      });
    return refresh(1000);
  }
  if (here) {
    const far = distance(here, my.spot),
      way = bearing(here, my.spot) - (compass() ?? 0),
      a = (way * Math.PI) / 180;
    const tip = [
      W / 2 + Math.sin(a) * W * 0.4,
      H / 2 - Math.cos(a) * W * 0.4,
    ];
    color(far < 15 ? GREEN : BLUE);
    circle(tip[0], tip[1], W * 0.04);
    card(
      "My car",
      far < 15
        ? "Here"
        : far < 1000
          ? `${Math.round(far)} m`
          : `${(far / 1000).toFixed(1)} km`,
      my.note || `Parked ${hours(seconds() - my.at)} h ago`,
    );
  } else card("My car", "…", my.note || "Looking for GPS");
  buttons(["Note", "Found"], (i) => {
    if (i)
      confirm("Forget the spot?", () => {
        my.spot = null;
      });
    else
      ask(my.note, (t) => {
        my.note = t;
      });
  });
  refresh(500);
}
