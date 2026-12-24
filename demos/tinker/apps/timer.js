app({ name: "Timer", color: "#2f9e8f", icon: ["...##...", "..####..", ".#....#.", "#...#..#", "#...#..#", "#...##.#", ".#....#.", "..####.."] });

let minutes = load("minutes", 5);
let left = 0;
let ends = 0;
let ticking = 0;

const shown = () => `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;

function draw() {
  const middle = W / 2;
  color(DARK);
  ring(middle, H / 2, W * 0.45, 12);
  color("#2ed3c6");
  if (ticking) arc(middle, H / 2, W * 0.45, 0, 360 * left / (minutes * 60), 12);
  color(WHITE);
  text(ticking ? shown() : `${minutes}:00`, middle, H * 0.42, HUGE);
  color(ticking ? RED : "#2ed3c6");
  button(ticking ? "Stop" : "Start", W * 0.32, H * 0.62, W * 0.36, H * 0.13, toggle);
  color(GRAY);
  if (!ticking) text("Up and Down: minutes", middle, H * 0.82, TINY);
}

function tick() {
  left = Math.max(0, Math.ceil((ends - now()) / 1000));
  if (left > 0) return;
  stop();
  vibrate(1500);
  beep(4);
  toast("Time's up");
}

function stop() {
  clearInterval(ticking);
  ticking = 0;
}

function toggle() {
  if (ticking) return stop();
  save("minutes", minutes);
  left = minutes * 60;
  ends = now() + left * 1000;
  ticking = setInterval(tick, 1000);
}

function onButton(name) {
  if (name === "start") return toggle();
  if (!ticking) minutes = Math.max(1, Math.min(99, minutes + (name === "up" ? 1 : -1)));
}
