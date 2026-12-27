import { z } from "zod";

export const NOTE_CHARS = 4000;

export const saidNote = z.object({
  key: z.uuid(),
  text: z.string().trim().max(NOTE_CHARS),
  atMs: z.number().nonnegative(),
  frame: z.number().int().nonnegative(),
  view: z.string().max(200),
  spot: z.object({ x: z.number().int().nonnegative(), y: z.number().int().nonnegative() }).nullable(),
  follows: z.number().int().positive().optional(),
  // Which choice of an offer was on screen, and whether the player settled on it.
  playing: z.object({ note: z.number().int().positive(), choice: z.number().int().nonnegative() }).optional(),
  verdict: z.enum(["pick", "none"]).optional(),
}).refine((said) => said.text || said.spot || said.verdict, "Write something, or click the watch to point at it");

export type SaidNote = z.infer<typeof saidNote>;
export interface Choice { label: string; app: string }
export interface Answer { text: string; choices: Choice[] }

export interface Note extends SaidNote {
  id: number;
  saidMs: number;
  state: "sent" | "seen" | "answered";
  answer?: Answer;
  // The player has put the answer away.
  done?: true | undefined;
}

export interface Talk {
  notes: Note[];
  listening: boolean;
  // The build that was ready when the agent last answered.
  answeredWith: number;
}
