const WIDE = 26, HIGH = 15, SOLID = 0, EXIT = 3, CRATE = 4, DOOR = 10;
const DOORS = { 1: ["door", "#d0c060"], 2: ["ambush", "#ff5fa8"], 4: ["secret", "#60ff90"] };
const SPOTS = [["Start", 5.5, 1.5, 0], ["Secret", 8.6, 9.5, 90], ["Lift", 4.5, 10.8, 0], ["Press", 21.9, 9.2, 195], ["Ambush", 15.5, 7.6, 140]];

function text(ctx, px, words, x, y, colour) {
  ctx.font = `${12 * px}px sans-serif`;
  ctx.textAlign = "center";
  ctx.lineWidth = 3 * px;
  ctx.strokeStyle = "#0b1020";
  ctx.strokeText(words, x, HIGH - y);
  ctx.fillStyle = colour;
  ctx.fillText(words, x, HIGH - y);
}

function box(ctx, colour, x, y, wide = 1, high = 1) {
  ctx.fillStyle = colour;
  ctx.fillRect(x, HIGH - y - high, wide, high);
}

function dot(ctx, colour, x, y, r) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.arc(x, HIGH - y, r, 0, 2 * Math.PI);
  ctx.fill();
}

export default [{
  name: "Map",
  size: ({ view }) => (view.world ? [WIDE, HIGH] : null),
  buttons: () => SPOTS.map(([name, x, y, degrees]) => ({ name, run: `view.jump(${x.toFixed(1)}, ${y.toFixed(1)}, ${degrees.toFixed(1)})` })),
  draw(ctx, { view }, px) {
    const w = view.world, labels = [];
    w.level.cells.forEach((cell, i) => {
      const x = i % WIDE, y = Math.floor(i / WIDE);
      box(ctx, cell === SOLID ? "#1c2436" : cell === EXIT ? "#50e8ff" : cell === CRATE ? "#8090ac" : cell < 0 ? "#2c3852" : x >= 13 ? "#1c5a70" : "#5a5348", x, y);
    });
    for (const d of w.doors) {
      const [name, colour] = DOORS[{ 0: 1, 2: 2, 4: 4 }[d.kind] ?? 1];
      box(ctx, colour, d.x, d.y);
      if (name !== "door") labels.push([name, d.x + 0.5, d.y + 1.2, colour]);
    }
    const movers = w.script.movers;
    if (movers) {
      for (const [name, block, height, colour] of [["lift", movers.lift, movers.lift.high, "#ffb040"], ["press", movers.press, movers.press.foot, "#ff7a30"]]) {
        box(ctx, colour, block.x, block.y);
        labels.push([`${name} ${height.toFixed(1)}`, block.x + 0.5, block.y - 0.6, colour]);
      }
    }
    for (const it of w.items) dot(ctx, "#b0ffb0", it.x, it.y, 0.16);
    for (const m of w.monsters) dot(ctx, m.awake ? "#ff4030" : "#a05050", m.x, m.y, 0.28);
    dot(ctx, "#fff", w.x, w.y, 0.3);
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2 * px;
    ctx.beginPath();
    ctx.moveTo(w.x, HIGH - w.y);
    ctx.lineTo(w.x + Math.sin(w.heading), HIGH - w.y - Math.cos(w.heading));
    ctx.stroke();
    for (const [words, x, y, colour] of labels) text(ctx, px, words, x, y, colour);
  },
}];
