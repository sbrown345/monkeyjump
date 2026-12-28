import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildAsync } from "../src/build/build.ts";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";

const ROOT = join(import.meta.dir, "..");

export interface Runner { loops?: number; radius?: number; onPickUp?: string; onUpdate?: string; pickUp?: string; field?: string; outside?: string; saves?: string; permissions?: string[]; type?: string; typecheck?: number }

const runnerSource = ({ loops = 0, radius = 20, onPickUp = "", onUpdate = "", pickUp = "pickUp", field = "", outside = "", saves = '"best" => 30' }: Runner) => `import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

function waste(loops as Number) as Void { for (var i = 0; i < loops; i++) {} }

${outside}
class RunnerView extends WatchUi.View {
    private var mX as Float = 40.0;
    private var mSpeed as Float = 90.0;
    private var mLast as Number = 0;
    private var mTrail as Array<Float> = [] as Array<Float>;
    private var mTimer as Timer.Timer = new Timer.Timer();
    private var mSeen as Number = 0;
    private var mWentBack as Boolean = false;
    ${field}
    function initialize() { View.initialize(); }
    function look() as Void { if (System.getTimer() < mSeen) { mWentBack = true; } mSeen = System.getTimer(); }
    function onShow() as Void {
        mTimer.start(method(:${pickUp}), 170, true);
        waste(${loops * 3});
        look();
        Application.Storage.setValue("game", {${saves}});
    }
    function ${pickUp}() as Void { waste(${loops * 3}); mTrail.add(mX); ${onPickUp} }
    function turn() as Void { waste(${loops}); mSpeed = -1.3 * mSpeed; }
    function onUpdate(dc as Graphics.Dc) as Void {
        var now = System.getTimer();
        look();
        mX += mSpeed * (mLast == 0 ? 0 : now - mLast) / 1000.0;
        mLast = now;
        if (mX > 400.0 || mX < 30.0) { mSpeed = -mSpeed; }
        ${onUpdate}
        waste(${loops});
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        dc.fillCircle(mX, 233, ${radius});
        WatchUi.requestUpdate();
    }
}

class RunnerInput extends WatchUi.BehaviorDelegate {
    private var mView as RunnerView;
    function initialize(view as RunnerView) { BehaviorDelegate.initialize(); mView = view; }
    function onKey(evt as WatchUi.KeyEvent) as Boolean { mView.turn(); return true; }
}

class BasicApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var view = new RunnerView();
        return [view, new RunnerInput(view)];
    }
}
`;

export async function buildRunner(tmp: string, name: string, runner: Runner, device = DEFAULT_DEVICE) {
  const dir = join(tmp, `runner-${name}`), basic = join(ROOT, "fixtures", "basic");
  mkdirSync(join(dir, "source"), { recursive: true });
  for (const part of ["resources", "manifest.xml", "monkey.jungle"]) cpSync(join(basic, part), join(dir, part), { recursive: true });
  writeFileSync(join(dir, "source", "Runner.mc"), runnerSource(runner));
  writeFileSync(join(dir, "manifest.xml"), readFileSync(join(basic, "manifest.xml"), "utf8").replace(/<iq:product id="[^"]*"/, `<iq:product id="${device}"`).replace(/type="[^"]*"/, `type="${runner.type ?? "watch-app"}"`).replace("<iq:permissions/>", `<iq:permissions>${(runner.permissions ?? []).map((id) => `<iq:uses-permission id="${id}"/>`).join("")}</iq:permissions>`));
  const built = await buildAsync(dir, { out: join(dir, "bin", "Runner.prg"), device, typecheck: runner.typecheck });
  if (!built.ok) throw new Error(built.raw);
  return built.prg!;
}
