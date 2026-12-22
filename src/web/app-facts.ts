import type { Simulator } from "../sim/sim.ts";

export function handlesMenu({ prg, vm }: Simulator): boolean {
  return [...prg.classdefs.values()].some((c) => c.fields.some((f) => vm.symName(f.sym) === "onMenu"));
}

export function usesAnt({ prg, vm }: Simulator): boolean {
  return prg.permissions.some((sym) => vm.symName(sym) === "Toybox_Ant");
}
