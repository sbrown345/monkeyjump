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
