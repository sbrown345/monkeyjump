import type { Simulator } from "../sim/sim.ts";
import type { VM } from "../vm/vm.ts";
import type { MObj, Value } from "../vm/values.ts";

export type DataObject = (path: string, values: Record<string, Value>) => MObj;

// Fills in an object Garmin's API declares as fields only, such as Activity.Info. A field the watch
// lacks isn't there, and one mj has no value for is null, as it is on a watch with nothing to report.
export function dataObjects(vm: VM, sim: Simulator): DataObject {
  const fieldsOf = new Map<string, Map<string, number>>();
  const fields = (path: string) => {
    let known = fieldsOf.get(path);
    if (!known) {
      const declared = Object.entries(sim.api.scopes[path] ?? {}).filter(([name, m]) => m.kind === "var" && !m.hidden && sim.apiAllowed(path, name));
      fieldsOf.set(path, (known = new Map(declared.map(([name]) => [name, vm.idOf(name)] as const).filter(([, id]) => id >= 0))));
    }
    return known;
  };
  return (path, values) => {
    const o = vm.newObject(vm.nativeClass(path)), unset: string[] = [];
    for (const [name, id] of fields(path)) {
      if (values[name] === undefined) unset.push(name);
      vm.setMember(o, id, values[name] ?? null);
    }
    if (unset.length) sim.warn("api", `${path}: mj doesn't simulate ${unset.join(", ")}, so ${unset.length === 1 ? "it is" : "they are"} null`);
    return o;
  };
}
