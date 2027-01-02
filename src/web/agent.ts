import { hasButton } from "../sim/profile.ts";
import type { AppInfo } from "./bundle.ts";
import type { DebugPanel } from "./debug/debugger.ts";
import { frameText, type Said } from "./debug/report.ts";
import { WATCH_BUTTONS } from "./keys.ts";
import type { Seat } from "./seat.ts";

const PRESS_MS = 80;
const THEN_MS = 500;
const LONGEST_MS = 600_000;
const DRAG_STEP_MS = 16;
const MOST_SLOW = 30;
const MOST_STEPS = 1000;
const STEPS = ["over", "into", "out", "back", "breakpoint"] as const;

type Input = Record<string, unknown>;
interface Annotations { readOnlyHint?: boolean; untrustedContentHint?: boolean; debugging?: boolean }

export interface AgentTool {
  name: string;
  description: string;
  inputSchema: object;
  annotations?: Annotations;
  execute(input: Input): Promise<unknown>;
}

// Chrome's trial has document.modelContext and a flat tool. The spec has since moved to window.toolManager and put the
// words under naturalLanguageProperties.
interface Registry { registerTool(tool: AgentTool & { naturalLanguageProperties: object }): unknown }
declare global {
  interface Window { toolManager?: Registry; mj?: Record<string, AgentTool["execute"]> }
  interface Document { modelContext?: Registry }
}

export interface AgentHooks {
  info: AppInfo;
  said: Said[];
  debug: DebugPanel | undefined;
  others: { name: string; open: string }[];
  seat(): Seat;
  advance(ms: number): Promise<void>;
  begin(): void;
  handBack(): void;
  restart(): void;
  turn(key: string, value: string): void;
  read(): Record<string, string>;
}

const schema = (properties: Record<string, object>, required: string[] = []) => ({ type: "object", properties, required });
const number = (description: string) => ({ type: "number", description });
const string = (description: string) => ({ type: "string", description });

function numberIn(input: Input, key: string, otherwise?: number): number {
  const value = input[key] ?? otherwise;
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`"${key}" takes a number`);
  return value;
}

function textIn(input: Input, key: string, otherwise?: string): string {
  const value = input[key] ?? otherwise;
  if (typeof value !== "string") throw new Error(`"${key}" takes text`);
  return value;
}

const msIn = (input: Input, key: string, otherwise?: number) => Math.max(0, Math.min(LONGEST_MS, numberIn(input, key, otherwise)));

export function agentTools({ info, said, debug, others, seat, advance, begin, handBack, restart, turn, read }: AgentHooks): AgentTool[] {
  const { profile, controls, title } = info, { width, height } = profile;
  const buttons = WATCH_BUTTONS.filter((key) => hasButton(profile, key));
  let heardMs = -1;
  const status = () => {
    const { sim } = seat(), printed = said.filter((l) => l.atMs > heardMs).map((l) => l.text);
    heardMs = sim.nowMs();
    return {
      atMs: Math.round(sim.nowMs()), frame: sim.frameCount, views: sim.views.map((v) => v.view.cls.name),
      ...(printed.length && { printed }),
      ...(sim.crash && { crashed: `${sim.crash.kind}: ${sim.crash.detail}`, stack: sim.crash.stack }),
      ...(sim.exited && { closed: true }),
      ...(debug?.stopped && { stoppedOnALine: debug.stopped }),
    };
  };
  const play = (how: (input: Input) => Promise<void> | void) => async (input: Input) => {
    begin();
    debug?.resume();
    await how(input);
    return status();
  };
  const running = () => { if (seat().down) throw new Error("the app isn't running: call restart"); };
  const then = number(`Watch milliseconds to go on for afterwards, ${THEN_MS} unless given`);
  const tools: AgentTool[] = [
    {
      name: "watch_status",
      description: `What ${title} is doing on the simulated ${profile.name}: time, frame, open views, new printed lines, a crash. While you use the other tools the watch's clock stands still between calls.`,
      inputSchema: schema({}), annotations: { readOnlyHint: true, untrustedContentHint: true },
      execute: async () => ({ app: title, watch: profile.name, screen: { width, height, round: profile.round, touch: profile.touch }, buttons: Object.fromEntries(buttons.map((b) => [b, controls[b] ?? ""])), simulated: read(), ...(others.length && { otherWatches: others }), ...status() }),
    },
    {
      name: "press_button",
      description: "Presses a watch button, holds it, lets go, then lets the app run on.",
      inputSchema: schema({ button: { type: "string", enum: buttons }, holdMs: number(`How long to hold it, ${PRESS_MS} unless given. A long press is 1000 or more`), thenMs: then }, ["button"]), annotations: { untrustedContentHint: true },
      execute: play(async (input) => {
        const key = textIn(input, "button"), watch = seat();
        if (!buttons.includes(key)) throw new Error(`the buttons are ${buttons.join(", ")}`);
        const hold = msIn(input, "holdMs", PRESS_MS), after = msIn(input, "thenMs", THEN_MS);
        running();
        watch.press(key);
        await advance(hold);
        watch.release(key);
        await advance(after);
      }),
    },
    ...(profile.touch ? [{
      name: "touch_screen",
      description: `Taps, holds or drags on the ${width}×${height} screen, then lets the app run on.`,
      inputSchema: schema({ x: number("Pixels from the left"), y: number("Pixels from the top"), toX: number("Where a drag ends"), toY: number("Where a drag ends"), holdMs: number(`How long the finger is down, ${PRESS_MS} unless given`), thenMs: then }, ["x", "y"]), annotations: { untrustedContentHint: true },
      execute: play(async (input) => {
        const x = numberIn(input, "x"), y = numberIn(input, "y"), toX = numberIn(input, "toX", x), toY = numberIn(input, "toY", y);
        const hold = msIn(input, "holdMs", PRESS_MS), after = msIn(input, "thenMs", THEN_MS), moves = toX === x && toY === y ? 0 : Math.max(1, Math.round(hold / DRAG_STEP_MS));
        running();
        await seat().touch(x, y, async (move) => {
          for (let i = 1; i <= moves; i++) { await advance(hold / moves); move(Math.round(x + ((toX - x) * i) / moves), Math.round(y + ((toY - y) * i) / moves)); }
          if (!moves) await advance(hold);
        });
        await advance(after);
      }),
    }] : []),
    {
      name: "wait", description: "Lets the app run for a while with nothing pressed.",
      inputSchema: schema({ ms: number("Watch milliseconds") }, ["ms"]), annotations: { untrustedContentHint: true },
      execute: play((input) => advance(msIn(input, "ms"))),
    },
    {
      name: "restart", description: "Closes the app and opens it again. What it saved stays.",
      inputSchema: schema({}), annotations: { untrustedContentHint: true },
      execute: play(async () => { heardMs = -1; restart(); await advance(THEN_MS); }),
    },
    ...(info.knobs.length ? [{
      name: "simulate", description: "Sets something the watch measures or reports, such as heart rate, battery or the time.",
      inputSchema: schema({ what: { type: "string", enum: info.knobs }, value: string("In the form watch_status shows under simulated"), thenMs: then }, ["what", "value"]), annotations: { untrustedContentHint: true },
      execute: play(async (input) => {
        const what = textIn(input, "what"), value = textIn(input, "value"), after = msIn(input, "thenMs", THEN_MS);
        if (!info.knobs.includes(what)) throw new Error(`this app has ${info.knobs.join(", ")}`);
        turn(what, value);
        await advance(after);
      }),
    }] : []),
    {
      name: "hand_back", description: "Gives the watch back to the person: it plays on in real time.",
      inputSchema: schema({}), annotations: { untrustedContentHint: true },
      execute: async () => { handBack(); return status(); },
    },
  ];
  if (!debug || !info.debug) return tools;
  const { files } = info.debug, debugging = { debugging: true, untrustedContentHint: true };
  return [...tools,
    {
      name: "evaluate",
      description: "Reads a value, calls a method or sets a variable in the running app, such as view.mLevel, view.mLevel = 3 or view.next(). The names view, delegate and app are the open ones.",
      inputSchema: schema({ source: string("A path, an assignment or a call. Not general Monkey C. A change shows on the screen after the next wait") }, ["source"]), annotations: debugging,
      execute: async (input) => { begin(); return { value: debug.evaluate(textIn(input, "source")), ...status() }; },
    },
    {
      name: "frame_draws",
      description: "Every draw call that made the frame now on the screen, with its arguments, source line, area and cost. With x and y it starts with the ones that painted that pixel.",
      inputSchema: schema({ x: number("Pixels from the left"), y: number("Pixels from the top") }), annotations: { ...debugging, readOnlyHint: true },
      execute: async (input) => {
        begin();
        await debug.exact();
        if (!debug.shot) throw new Error("nothing is drawn yet");
        return { draws: frameText(seat().sim, debug.shot, input.x === undefined ? null : { x: numberIn(input, "x"), y: numberIn(input, "y") }) };
      },
    },
    ...(Object.keys(files).length ? [{
      name: "read_source", description: `Reads the app's Monkey C. Files: ${Object.keys(files).join(", ")}`,
      inputSchema: schema({ file: string("One of the files"), from: number("First line"), to: number("Last line") }, ["file"]), annotations: { ...debugging, readOnlyHint: true },
      execute: async (input: Record<string, unknown>) => {
        const text = files[textIn(input, "file")];
        if (text === undefined) throw new Error(`the files are ${Object.keys(files).join(", ")}`);
        const lines = text.split("\n"), from = Math.max(1, numberIn(input, "from", 1)), to = Math.min(lines.length, numberIn(input, "to", lines.length));
        return { source: lines.slice(from - 1, to).map((l, i) => `${from + i} ${l}`).join("\n") };
      },
    }] : []),
    {
      name: "go_back", description: "Goes back some frames, or to a frame by its number, by playing the recording again from the start. The app then carries on from there.",
      inputSchema: schema({ frames: number("How many frames, 1 unless given"), toFrame: number("The frame to go to instead, such as one from slow_frames") }), annotations: debugging,
      execute: play((input) => (input.toFrame === undefined ? debug.back(Math.max(1, Math.round(numberIn(input, "frames", 1)))) : debug.toFrame(Math.max(1, Math.round(numberIn(input, "toFrame")))))),
    },
    {
      name: "slow_frames", description: "Finds stutters: the slowest frames since the app opened, what each spent over the usual frame and the most on, and the input before it. Its advice lists waste in the latest frames, such as waits for the GPU, each with its line and a fix. Timer and input callbacks that ran just before a frame count as part of it.",
      inputSchema: schema({ count: number("How many, 5 unless given") }), annotations: { ...debugging, readOnlyHint: true },
      execute: async (input) => { begin(); return debug.slow(Math.max(1, Math.min(MOST_SLOW, Math.round(numberIn(input, "count", 5))))); },
    },
    {
      name: "break_at", description: "Stops the app at a line of its source. The next press_button, wait or other playing tool comes back early, with the line, the calls and the variables. Playing on lets it run again. Returns all breakpoints with how often each was reached.",
      inputSchema: schema({ file: string("One of read_source's files"), line: number("The line. If no code runs there, the next one that does"), when: string("Stop only if this is true as the line is about to run, such as mLevel == 3 && i > 10. It reads locals, fields and lists, with .size() and .length(), and can't call the app's methods"), remove: { type: "boolean", description: "Take the breakpoint away" } }, ["file", "line"]), annotations: debugging,
      execute: async (input) => { begin(); debug.stopAt(textIn(input, "file"), numberIn(input, "line"), input.remove === true ? null : textIn(input, "when", "")); return { breakpoints: debug.breakpoints }; },
    },
    {
      name: "watch_values", description: "Pins values to read at every line while the app is stopped at one. evaluate reads an object as it was after the callback, so use this to see a field change line by line. Replaces the ones pinned before.",
      inputSchema: schema({ values: { type: "array", items: { type: "string" }, description: "Such as mLevel, mFoes.size() or mX - mCameraX" } }, ["values"]), annotations: debugging,
      execute: async (input) => {
        const { values } = input;
        if (!Array.isArray(values) || !values.every((v) => typeof v === "string")) throw new Error('"values" takes a list of texts');
        begin();
        return { values: debug.pin(values), ...status() };
      },
    },
    {
      name: "step", description: "While stopped on a line, moves through the lines that callback ran, forwards or backwards.",
      inputSchema: schema({ how: { type: "string", enum: STEPS, description: "over, into and out of calls, back a line, or on to the next breakpoint in the same callback" }, times: number("How many times, 1 unless given") }, ["how"]), annotations: debugging,
      execute: async (input) => {
        const how = STEPS.find((s) => s === input.how), times = Math.max(1, Math.min(MOST_STEPS, Math.round(numberIn(input, "times", 1))));
        if (!how) throw new Error(`"how" takes ${STEPS.join(", ")}`);
        if (!debug.paused) throw new Error("the app isn't stopped on a line: use break_at, then play on");
        begin();
        let moved = 0;
        while (moved < times && debug.step(how)) moved++;
        return { ...(moved < times && { note: how === "back" ? "that is the first line the callback ran" : how === "breakpoint" ? "no more breakpoints in this callback: play on" : "that is the end of the callback: play on" }), ...status() };
      },
    },
    {
      name: "bug_report", description: "A report of the frame now on the screen: what the player did, what the app printed, every draw call and the app's objects.",
      inputSchema: schema({ wrong: string("What is wrong") }), annotations: { ...debugging, readOnlyHint: true },
      execute: async (input) => { begin(); await debug.exact(); return { report: debug.report(textIn(input, "wrong", "")) }; },
    },
  ];
}

export function offerTools(tools: AgentTool[]) {
  const registry = window.toolManager ?? document.modelContext;
  window.mj = {};
  for (const tool of tools) {
    const { description, inputSchema, annotations } = tool;
    // Chrome tells the agent only that a tool failed, not why, so the reason has to be a result.
    const execute = async (input: Input = {}) => {
      try {
        return await tool.execute(input);
      } catch (e) {
        return { error: e instanceof Error ? e.message : String(e) };
      }
    };
    window.mj[tool.name] = execute;
    void Promise.resolve(registry?.registerTool({ ...tool, execute, naturalLanguageProperties: { description, inputSchema, annotations } })).catch((e: unknown) => console.warn(e));
  }
}
