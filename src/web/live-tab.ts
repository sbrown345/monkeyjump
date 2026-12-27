import { Controller, type ControllerEvent, type Hand } from "./controller.ts";
import type { LiveRequest, LiveStep } from "./live.ts";
import type { Talk } from "./notes.ts";

interface Controls {
  title: string;
  watch: string;
  hear(talk: Talk): void;
  showSession(id?: string): void;
  screen(): HTMLCanvasElement;
  pause(): void;
  step(): void;
  inspect(source: string): string;
  release(): void;
  playing(): boolean;
  playerInput(): boolean;
  hand: Hand;
}

export function connectTab(token: string, controls: Controls) {
  const { width, height } = controls.screen(), controller = new Controller(controls.hand, { width, height });
  let session = "", current: LiveRequest | undefined, interrupted = "";
  const key = `mj-live-session-${token}`;
  try { session = sessionStorage.getItem(key) ?? ""; } catch {}

  function cancel(reason: string) {
    if (current && !interrupted) {
      interrupted = reason;
      if (controls.playing()) controls.release();
    }
  }
  function check() {
    if (!current) return;
    if (Date.now() >= current.deadline) cancel("Live request timed out");
    if (interrupted) throw new Error(interrupted);
  }
  async function run(step: LiveStep) {
    if (step.tool === "shot") return controls.screen().toDataURL("image/png");
    if (step.tool === "inspect") return { value: controls.inspect(step.source) };
    if (step.tool !== "watch_status" && controls.playerInput()) throw new Error("Player is using the watch");
    if (step.tool === "touch_screen") {
      const { width, height } = controls.screen();
      if (step.x < 0 || step.y < 0 || step.x >= width || step.y >= height) throw new Error(`Tap inside the ${width}×${height} screen`);
    }
    if (step.tool === "pause") controls.pause();
    if (step.tool === "step") controls.step();
    const tool = step.tool === "pause" || step.tool === "step" ? "watch_status" : step.tool;
    const execute = window.mj?.[tool];
    if (!execute) throw new Error(`This watch doesn't support ${tool}`);
    const result = await execute(step);
    if (result && typeof result === "object" && "error" in result) throw new Error(String(result.error));
    if (!result || typeof result !== "object") throw new Error("Missing watch result");
    return { ...result, agentPlaying: controls.playing() };
  }
  function connect() {
    const socket = new WebSocket(`ws://${location.host}/watch?token=${token}&session=${encodeURIComponent(session)}`);
    const visibility = () => {
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ visible: !document.hidden, title: controls.title, watch: controls.watch }));
    };
    document.addEventListener("visibilitychange", visibility);
    socket.onmessage = async ({ data }) => {
      const message: LiveRequest | { session: string; shortId: string } | { controller: ControllerEvent[] | null } | { talk: Talk } = JSON.parse(data);
      if ("talk" in message) return controls.hear(message.talk);
      if ("controller" in message) return message.controller ? controller.hear(message.controller) : controller.lost();
      if ("session" in message) {
        session = message.session;
        controls.showSession(message.shortId);
        visibility();
        try { sessionStorage.setItem(key, session); } catch {}
        return;
      }
      const { id, steps } = message;
      if (current) return socket.send(JSON.stringify({ id, error: "Watch is busy" }));
      current = message;
      interrupted = "";
      const results = [];
      try {
        for (const step of steps) {
          check();
          results.push(await run(step));
        }
        check();
        socket.send(JSON.stringify({ id, results }));
      } catch (error) {
        cancel("Script stopped");
        socket.send(JSON.stringify({ id, error: error instanceof Error ? error.message : String(error) }));
      } finally { current = undefined; }
    };
    socket.onclose = () => {
      document.removeEventListener("visibilitychange", visibility);
      controls.showSession();
      controller.lost();
      cancel("Disconnected");
      setTimeout(connect, 1000);
    };
  }
  connect();
  return { check, takeover: () => cancel("Player took over. Remaining live steps cancelled") };
}
