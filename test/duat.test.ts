import { expect, test } from "bun:test";
import { Session } from "../src/session.ts";
import { sharedPrg } from "./fixtures.ts";

const TITLE = 1, PLAY = 3, PAUSED = 4;
const inPlay = () => {
  const session = new Session(sharedPrg("demos/duat"), { logFile: false }).start();
  session.run("wait 6s; press enter; wait 300ms; press enter; wait 1s; expect view.mWorld.mAmmo == 8");
  return session;
};
const SLAIN = "call view.mWorld.hurtPlayer 900; wait 1500ms; expect view.mWorld.mDead == true";
const WON = "set view.mWorld.mWon true; wait 500ms";

for (const [screen, reach] of [["slain", SLAIN], ["win", WON]] as const) {
  test(`BACK on the ${screen} screen shows the title, and only the next one leaves the game`, () => {
    const session = inPlay();
    session.run(`${reach}; press back; wait 500ms`);
    expect(session.sim.exited).toBe(false);
    session.run(`expect view.mMode == ${TITLE}; press back; wait 500ms`);
    expect(session.sim.exited).toBe(true);
  });

  test(`START on the ${screen} screen starts again without a strike`, () => {
    inPlay().run(`${reach}; press enter; wait 1s; expect view.mWorld.mAmmo == 8; expect view.mWorld.mDead == false; expect view.mWorld.mWon == false; press enter; wait 500ms; expect view.mWorld.mAmmo == 7`);
  });
}

test("START resumes a paused game without a strike, and the next one strikes", () => {
  inPlay().run("press back; wait 300ms; press enter; wait 300ms; expect view.mWorld.mAmmo == 8; press enter; wait 500ms; expect view.mWorld.mAmmo == 7");
});

test("START resumes without a strike when another button goes down before it is let go", () => {
  const session = inPlay();
  session.run("press back; wait 300ms");
  session.sim.pressKey("enter", 600);
  session.run("wait 200ms; press up; wait 600ms; expect view.mWorld.mWalkDir == 1; expect view.mWorld.mAmmo == 8");
});

test("BACK pauses, resumes and pauses again", () => {
  const session = inPlay();
  for (const mode of [PAUSED, PLAY, PAUSED]) session.run(`press back; wait 300ms; expect view.mMode == ${mode}`);
});
