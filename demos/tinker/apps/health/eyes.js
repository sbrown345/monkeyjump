app({
  name: "Eyes",
  about: "Every 20 minutes, look 20 seconds at something far away",
  color: "#4fd1c5",
  icon: [
    "........",
    "..####..",
    ".#....#.",
    "#..##..#",
    "#..##..#",
    ".#....#.",
    "..####..",
    "........",
  ],
});

const WORK = 20 * 60,
  REST = 20;
const today_ = keepToday({ rests: 0 });

function draw() {
  const work = alarmLeft("work"),
    rest = alarmLeft("rest");
  color(rest !== null ? ORANGE : TEAL);
  if (rest !== null) {
    gauge(rest / REST);
    card("Look far away", rest, "Blink a few times");
  } else if (work !== null) {
    gauge(work / WORK);
    card("Next rest", duration(work), `${today_.rests} today`);
  } else card("Eyes", "20-20-20", `${today_.rests} rests today`);
  buttons([work === null && rest === null ? "Start" : "Stop"], () => {
    const running = work !== null || rest !== null;
    alarm("work", running ? 0 : WORK);
    alarm("rest", 0);
  });
  if (work !== null || rest !== null) refresh(1000);
}

function onAlarm(name) {
  if (name === "work") return alarm("rest", REST);
  today_.rests++;
  alarm("work", WORK);
}
