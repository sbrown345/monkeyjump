import type { Profile } from "../sim/profile.ts";
import type { Finding } from "./lint.ts";

type StoreSpace = Pick<Profile, "name" | "storeSpaceBytes">;

const mb = (bytes: number) => `${(bytes / 2 ** 20).toFixed(1)} MB`;
const limitOf = ({ name, storeSpaceBytes }: StoreSpace) => `the ${mb(storeSpaceBytes!)} the ${name} has for all apps from the Connect IQ store together (maxPrgFilespace in Garmin's device file)`;

export function lintStoreSize(prgBytes: number, watch: StoreSpace): Finding[] {
  if (watch.storeSpaceBytes === null || prgBytes <= watch.storeSpaceBytes / 2) return [];
  if (prgBytes <= watch.storeSpaceBytes) {
    return [{ severity: "warn", rule: "store-size", message: `This build takes ${mb(prgBytes)} of ${limitOf(watch)}, which leaves ${mb(watch.storeSpaceBytes - prgBytes)} for every other app. Anyone with several apps may have to delete some to install it. Cut pictures and sounds to make it smaller.` }];
  }
  return [{ severity: "warn", rule: "store-size", message: `This build takes ${mb(prgBytes)} on the watch, more than ${limitOf(watch)}. Expect it not to install from the store, even on an empty watch. The .iq you upload is compressed, so its size doesn't show this. A copy over USB can still install. Cut pictures and sounds to get below the limit.` }];
}

export function fullStoreSpaceNote(appBytes: number, watch: StoreSpace): string | undefined {
  if (watch.storeSpaceBytes === null || appBytes <= watch.storeSpaceBytes) return undefined;
  return `The apps total ${mb(appBytes)}, more than ${limitOf(watch)}. Copies over USB count too, so expect the phone to show no space available and store installs to stay queued until enough apps are deleted.`;
}
