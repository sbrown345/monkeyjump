export interface StubEntry {
  mode: "stub" | "approx";
  note: string;
}

export const STUBBED_APIS: Record<string, StubEntry> = {
  "Toybox.Graphics.Dc.drawAngledText": { mode: "approx", note: "drawn without rotation" },
  "Toybox.Graphics.Dc.drawRadialText": { mode: "approx", note: "drawn as straight text" },
  "Toybox.Ant.GenericChannel.enableEncryption": { mode: "stub", note: "returns false; ANT encryption isn't simulated" },
  "Toybox.Complications.Complication.getIcon": { mode: "stub", note: "returns null; system complication icons aren't bundled" },
  "Toybox.Complications.exitTo": { mode: "stub", note: "no-op; native complication targets don't run in mj" },
  "Toybox.Complications.updateComplication": { mode: "stub", note: "no-op; complication publishing isn't persisted" },
  "Toybox.UserProfile.getUserActivityHistory": { mode: "stub", note: "returns null; user activity history isn't simulated" },
  "Toybox.WatchUi.animate": { mode: "stub", note: "no-op; WatchUi property animations don't run" },
  "Toybox.WatchUi.Menu2.setIcon": { mode: "stub", note: "ignored; Menu2 icons aren't drawn" },
  "Toybox.ActivityRecording.Session.setTimerEventListener": { mode: "stub", note: "never fires; recording timer events aren't simulated" },
  "Toybox.ActivityRecording.Session.addLap": { mode: "stub", note: "no-op; FIT files aren't written" },
  "Toybox.Communications.registerForPhoneAppMessages": { mode: "stub", note: "no companion phone app runs in mj" },
  "Toybox.Communications.registerForPhoneAppMessageErrors": { mode: "stub", note: "no companion phone app runs in mj" },
  "Toybox.Communications.setMailboxListener": { mode: "stub", note: "deprecated mailbox API isn't simulated" },
  "Toybox.Communications.getMailbox": { mode: "stub", note: "returns null; deprecated mailbox API isn't simulated" },
  "Toybox.Communications.startSync": { mode: "stub", note: "no-op; Wi-Fi sync mode isn't simulated" },
  "Toybox.Communications.startSync2": { mode: "stub", note: "no-op; Wi-Fi sync mode isn't simulated" },
  "Toybox.System.isAppInstalled": { mode: "stub", note: "always returns false" },
  "Toybox.Sensor.enableSensorEvents": { mode: "stub", note: "callback never fires; use Sensor.getInfo or registerSensorDataListener" },
};

export function stubWarning(sim: { warn(kind: string, text: string): void }, path: string): void {
  const entry = STUBBED_APIS[path];
  if (entry) sim.warn(entry.mode, `${path.replace(/^Toybox\./, "")} is not simulated: ${entry.note}`);
}
