import type { SavedTape } from "./debug/report.ts";

export type ClockPoint = [voiceMs: number, watchMs: number];

export interface Launch { report: string; clock: ClockPoint[] }

export interface Recording { mj: 1; app: string; device: string; voiceMs: number; launches: Launch[]; talkedOver?: true }

export interface Comment { id: string; at: string; atMs: number; text: string; replay?: string }

export interface PlayData { id: string; recording: Recording; tapes: Record<string, SavedTape>; earlier: Record<string, string>; comments: Comment[]; hasVoice: boolean; server?: { token: string; name: string } }

export const VOICE_FILE = "voice.wav";
export const RECORDING_FILE = "recording.json";
export const REPORT_NAME = /^launch-\d+\.zip$/;

export const clockTime = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

export function watchTimeAt({ launches, voiceMs: length }: Recording, voiceMs: number): { report: string; watchMs: number } {
  if (voiceMs > length) throw new Error(`The recording is ${clockTime(length)} long`);
  const { report, clock } = launches.findLast((l) => l.clock[0]![0] <= voiceMs) ?? launches[0]!;
  const next = clock.findIndex(([voice]) => voice > voiceMs);
  if (next <= 0) return { report, watchMs: clock.at(next)![1] };
  const [fromVoice, fromWatch] = clock[next - 1]!, [toVoice, toWatch] = clock[next]!;
  return { report, watchMs: fromWatch + ((toWatch - fromWatch) * (voiceMs - fromVoice)) / (toVoice - fromVoice) };
}

export function recordingText({ app, device, voiceMs, launches, talkedOver }: Recording): string {
  return `# ${app}: ${talkedOver ? "a recording, watched again and talked over" : "played and talked through"}

- \`${VOICE_FILE}\`: ${clockTime(voiceMs)} of the player's microphone, 16 kHz mono. The game's own sound isn't mixed in.
- \`launch-N.zip\`: every input since the app opened, on \`${device}\`. ${talkedOver ? "The person talking was watching these, not playing. Going to another moment starts another line below." : "A restart or a rewind starts another one."}
- \`${RECORDING_FILE}\`: pairs of voice and watch time, in milliseconds.

${launches.map(({ report, clock }) => `- ${clockTime(clock[0]![0])} to ${clockTime(clock.at(-1)![0])} of the voice is in \`${report}\``).join("\n")}

Listen to \`${VOICE_FILE}\` or transcribe it with times. Then go to what the player was talking about, by the time in the voice:

\`\`\`sh
mj replay <this folder> --voice 3:42 "shot out/moment.png; inspect view 2"
\`\`\`

\`mj play <this folder>\` opens it in a browser, with the voice and the watch in step.

People speak after they see something, so look at the 5 seconds before a remark too.
`;
}
