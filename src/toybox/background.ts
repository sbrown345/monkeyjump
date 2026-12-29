import { type Goal, GOALS, MIN_TEMPORAL_S, SERVICE_EVENTS, type NotificationMessage, type NotificationRec } from "../sim/processes.ts";
import { RES_TYPE } from "../sim/resources.ts";
import { storedFormBytes } from "./stored-form.ts";
import { valueToJson, jsonToValue, type Simulator } from "../sim/sim.ts";
import { isEncodable, toNum, VmError, type VM } from "../vm/vm.ts";
import { MDict, MObj, MResourceId, type Value } from "../vm/values.ts";
import { makeMoment } from "./system.ts";

// Background.exit's docs: "approximately 8 KB".
const EXIT_DATA_LIMIT = 8 * 1024;
const NOTIFICATION_MESSAGE_TYPE_DISMISSED = 1;
const NOTIFICATION_MESSAGE_TYPE_SELECTED = 2;

export function installBackground(vm: VM, sim: Simulator) {
  const sys = sim.sys;
  const A = (a: Value[], i: number): Value => (i < a.length ? a[i]! : null);
  const exception = (path: string) => {
    const c = vm.nativeClass(path, "Toybox.Lang.Exception");
    vm.defNative(c, "initialize", (vm, self, a) => {
      (self as MObj).nat = { message: a.length ? vm.str(a[0]!) : null };
      return null;
    });
  };
  exception("Toybox.Background.InvalidBackgroundTimeException");
  exception("Toybox.Background.ExitDataSizeLimitException");

  const badTime = (why: string) => vm.throwException("Toybox.Background.InvalidBackgroundTimeException", why);

  const goalOf = (type: Value): Goal => {
    if (!isEncodable(type)) vm.typeMismatch("Number/Float/Boolean/Long/Double", type);
    return (Object.keys(GOALS) as Goal[]).find((goal) => GOALS[goal] === toNum(type)) ?? badGoal(type);
  };
  const badGoal = (type: Value): never => { throw new VmError("Invalid Value", `${vm.str(type)} is none of Application.GOAL_TYPE_*`); };

  const BG = vm.nativeModule("Toybox.Background");
  vm.defFns(BG, {
    registerForTemporalEvent: (_vm, _s, a) => {
      sim.requirePermission("Background", "Background.registerForTemporalEvent");
      const t = A(a, 0);
      const path = t instanceof MObj ? t.cls.path : "";
      const secs = t instanceof MObj ? toNum((t.nat as { v: number }).v) : NaN;
      const now = sim.timeS();
      const earliest = sys.lastTemporalS === null ? now : sys.lastTemporalS + MIN_TEMPORAL_S;
      if (path === "Toybox.Time.Duration") {
        if (secs < MIN_TEMPORAL_S) badTime("Background event period cannot be less than 5 minutes");
        sys.temporal = { everyS: secs };
        // Not in the SDK docs: developers report the first event of an interval comes as soon as the 5 minutes since the last one allow.
        sys.nextTemporalS = Math.max(now, earliest);
      } else if (path === "Toybox.Time.Moment") {
        // registerForTemporalEvent's docs: for watch-apps and widgets the restriction is cleared on application startup if the event was specified using a Moment.
        const from = sys.momentFreeSinceStart ? now : earliest;
        if (secs < from && secs > now) badTime(`a temporal event can't come less than 5 minutes after the last one (${Math.round(from - secs)} s too early)`);
        sys.temporal = { atS: secs };
        sys.nextTemporalS = Math.max(now, secs, from);
      } else badTime("registerForTemporalEvent takes a Time.Moment or a Time.Duration");
      sys.registration++;
      sim.armClockEvents();
      return null;
    },
    deleteTemporalEvent: () => {
      sys.temporal = null;
      sys.nextTemporalS = null;
      sys.registration++;
      return null;
    },
    getTemporalEventRegisteredTime: (vm) => {
      const t = sys.temporal;
      if (!t) return null;
      if ("atS" in t) return makeMoment(vm, t.atS);
      const d = vm.newObject(vm.nativeClass("Toybox.Time.Duration"));
      d.nat = { v: t.everyS };
      return d;
    },
    getLastTemporalEventTime: (vm) => (sys.lastTemporalS === null ? null : makeMoment(vm, sys.lastTemporalS)),
    ...Object.fromEntries((["steps", "sleep", "wake", "activity", "message", "signin"] as const).flatMap((event) => {
      const { named } = SERVICE_EVENTS[event], without = () => sys.registered.filter((e) => e !== event);
      const register = (events: typeof sys.registered) => {
        sys.registered = events;
        sim.armClockEvents();
        return null;
      };
      return [
        [`registerFor${named}`, () => {
          sim.requirePermission("Background", `Background.registerFor${named}`);
          return register([...without(), event]);
        }],
        [`delete${named}`, () => register(without())],
        [`get${named}Registered`, () => sys.registered.includes(event)],
      ];
    })),
    registerForGoalEvent: (_vm, _s, a) => {
      sim.requirePermission("Background", "Background.registerForGoalEvent");
      const goal = goalOf(A(a, 0));
      sys.goals = [...sys.goals.filter((g) => g !== goal), goal];
      return null;
    },
    deleteGoalEvent: (_vm, _s, a) => {
      const goal = goalOf(A(a, 0));
      sys.goals = sys.goals.filter((g) => g !== goal);
      return null;
    },
    getGoalEventRegistered: (_vm, _s, a) => sys.goals.includes(goalOf(A(a, 0))),
    exit: (vm, _s, a) => {
      if (sim.process !== "background") return null;
      const data = valueToJson(A(a, 0));
      if (storedFormBytes(A(a, 0)) > EXIT_DATA_LIMIT) vm.throwException("Toybox.Background.ExitDataSizeLimitException", `Background.exit takes about 8 KB of data at most`);
      return sim.exitBackground(data);
    },
    requestApplicationWake: (vm, _s, a) => {
      if (sim.process !== "background") return null;
      const text = vm.str(A(a, 0));
      sys.wakeRequests.push({ ms: Math.round(sim.nowMs() * 10) / 10, text });
      sim.systemEvent(`wake request "${text}"`);
      return null;
    },
    getBackgroundData: () => (sim.process === "background" && sys.pendingData ? jsonToValue(sys.pendingData.data) : null),
  });

  const Service = vm.nativeClass("Toybox.System.ServiceDelegate");
  const endsTheService = (event: string) => () => {
    sim.warn("background", `ServiceDelegate.${event}() isn't overridden: Garmin's own ends the app. Return your own ServiceDelegate from getServiceDelegate()`);
    return sim.process === "background" ? sim.exitBackground(null) : sim.exitApp(`ServiceDelegate.${event}()`);
  };
  vm.defFns(Service, { initialize: () => null, ...Object.fromEntries(Object.values(SERVICE_EVENTS).map(({ calls: event }) => [event, endsTheService(event)])) });

  const textOf = (v: Value): string => (v instanceof MResourceId && sim.res.type(v.id) === RES_TYPE.STRING ? vm.str(sim.res.string(v.id)) : vm.str(v ?? ""));
  const opt = (o: Value, name: string): Value | undefined => {
    const id = vm.idOf(name);
    return o instanceof MDict && id >= 0 && o.has(vm.sym(id)) ? o.get(vm.sym(id)) : undefined;
  };
  const N = vm.nativeModule("Toybox.Notifications");
  vm.nativeClass("Toybox.Notifications.NotificationMessage");
  vm.defConst(N, "NOTIFICATION_MESSAGE_TYPE_DISMISSED", NOTIFICATION_MESSAGE_TYPE_DISMISSED);
  vm.defConst(N, "NOTIFICATION_MESSAGE_TYPE_SELECTED", NOTIFICATION_MESSAGE_TYPE_SELECTED);
  vm.defFns(N, {
    showNotification: (vm, _s, a) => {
      sim.requirePermission("Notifications", "Notifications.showNotification");
      const o = A(a, 2);
      const body = opt(o, "body");
      const actions = opt(o, "actions");
      const data = opt(o, "data");
      if (opt(o, "dismissPrevious") !== false) for (const n of sys.notifications) n.open = false;
      const rec = {
        ms: Math.round(sim.nowMs() * 10) / 10,
        from: sim.process,
        title: textOf(A(a, 0)),
        subTitle: textOf(A(a, 1)),
        ...(body !== undefined && body !== null && { body: textOf(body) }),
        actions: Array.isArray(actions) ? actions.map((x) => ({ label: textOf(opt(x, "label") ?? null), data: valueToJson(opt(x, "data") ?? null) })) : [],
        data: valueToJson(data ?? null),
        hasData: data !== undefined,
        open: true,
      };
      sys.notifications.push(rec);
      sim.systemEvent(`notification "${rec.title}": ${rec.subTitle}${rec.actions.length ? ` [${rec.actions.map((x) => x.label).join(" | ")}]` : ""}`);
      return null;
    },
    registerForNotificationMessages: (_vm, _s, a) => {
      sim.notificationCallback = A(a, 0);
      sim.schedule(sim.now(), "notification messages", () => sim.deliverNotificationMessages());
      return null;
    },
  });
}

export interface NotificationLaunch { data: unknown; message: NotificationMessage }

// The Notifications guide: every notification has a launch action, and :data goes with it. A chosen action's data
// reaches AppBase.onStart instead. Returns what to start the app with when it is closed. Whether the watch starts an app
// that is already on screen again isn't in the SDK docs: mj doesn't.
export function answerNotification(sim: Simulator, notification: NotificationRec, choice: "dismiss" | "open" | NotificationRec["actions"][number]): NotificationLaunch | null {
  const { actions, data, hasData } = notification, { messages } = sim.sys;
  notification.open = false;
  if (choice === "dismiss") {
    // showNotification's docs: no actions and no data, no message when it is dismissed.
    if (actions.length || hasData) messages.push({ type: NOTIFICATION_MESSAGE_TYPE_DISMISSED, action: null, data });
  } else {
    const message: NotificationMessage = { type: NOTIFICATION_MESSAGE_TYPE_SELECTED, action: choice === "open" ? null : choice.data, data };
    messages.push(message);
    if (sim.exited || sim.crash) return { data: choice === "open" ? data : choice.data, message };
  }
  sim.deliverNotificationMessages();
  return null;
}

export function launchFromNotification(sim: Simulator, data: unknown) {
  const state = new MDict(), id = sim.vm.idOf("launchedFromNotification");
  if (id >= 0) state.put(sim.vm.sym(id), jsonToValue(data));
  sim.launchState = state;
}
