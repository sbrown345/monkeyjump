export interface MotionSample { t: number; ax: number; ay: number; az: number; heading?: number }

export function parseMotion(text: string): MotionSample[] {
  if (text.trim().startsWith("[")) return JSON.parse(text) as MotionSample[];
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !/^[a-z#]/i.test(l))
    .map((l) => {
      const [t, ax, ay, az, heading] = l.split(/[,\s]+/).map(Number);
      return { t: t!, ax: ax!, ay: ay!, az: az!, ...(heading !== undefined && { heading }) };
    });
}
