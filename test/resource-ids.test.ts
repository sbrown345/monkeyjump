import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Session } from "../src/session.ts";
import { buildRunner } from "./runner-app.ts";

test("menu items keep different resource ids apart, and has agrees with the module about a call the watch lacks", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "mj-rez-"));
  try {
    const prg = await buildRunner(tmp, "rez", {
      typecheck: 0,
      field: "var mTold = false;",
      onUpdate: `if (!mTold) { mTold = true;
        var m = new WatchUi.Menu2({}); m.addItem(new WatchUi.MenuItem("a", null, Rez.Strings.AppName, null)); m.addItem(new WatchUi.MenuItem("b", null, Rez.Drawables.LauncherIcon, null));
        System.println("found " + m.findItemById(Rez.Drawables.LauncherIcon) + " " + m.findItemById(Rez.Strings.AppName));
        System.println("has " + (WatchUi has :requestUpdate) + " " + (self has :requestUpdate)); }`,
    });
    const told = (lackingApis: string[]) => {
      const { sim } = new Session(prg!, { logFile: false, lackingApis }).start();
      sim.runFor(200);
      return sim.log.map((l) => l.text).filter((t) => /^(found|has)/.test(t));
    };
    expect(told([])).toEqual(["found 1 0", "has true true"]);
    expect(told(["Toybox.WatchUi.requestUpdate"])).toEqual(["found 1 0", "has false false"]);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}, 60_000);

test("in a view, a plain name is the app's own class before one of Garmin's", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "mj-own-name-"));
  try {
    const prg = await buildRunner(tmp, "own-name", {
      typecheck: 0,
      outside: "class Menu { function open() { return 7; } }",
      field: "var mMenu = new Menu(); var mTold = false;",
      onUpdate: `if (!mTold) { mTold = true; System.println("open " + mMenu.open() + " " + (new Menu()).open() + " " + (new WatchUi.Menu() has :open)); }`,
    });
    const { sim } = new Session(prg!, { logFile: false }).start();
    sim.runFor(200);
    expect(sim.crash).toBeNull();
    expect(sim.log.map((l) => l.text)).toContain("open 7 7 false");
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}, 60_000);
