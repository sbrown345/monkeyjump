export interface HoldShortcuts { source: string; opens: Record<string, string> }

const BY_DEVICE_PREFIX: Record<string, HoldShortcuts> = {
  fenix9: {
    source: "Garmin's fenix 9 manual",
    opens: { enter: "voice commands", esc: "the recently used apps", down: "the music controls", light: "the controls menu" },
  },
};

export const holdShortcutsOf = (deviceId: string): HoldShortcuts | undefined =>
  Object.entries(BY_DEVICE_PREFIX).find(([prefix]) => deviceId.startsWith(prefix))?.[1];

const NAMES: Record<string, string> = { enter: "START", esc: "BACK" };

export function holdWarning(key: string, known: HoldShortcuts | undefined): string {
  const name = NAMES[key] ?? key.toUpperCase(), opens = known?.opens[key];
  const what = opens
    ? `holding ${name} opens ${opens} on this watch unless its user changed that shortcut (${known.source}), which covers the app`
    : `holding ${name} may open a shortcut of the watch, which covers the app: many Garmin watches have shortcuts on held buttons, and mj has no list for this one`;
  return `${what}. Use a short press or a touch instead`;
}

export const isHoldWarning = (text: string): boolean => /^holding \S+ (opens|may open) /.test(text);
