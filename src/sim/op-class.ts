import { OP_NAMES } from "../vm/vm.ts";

export const OP_CLASS_OF: Record<string, string> = {};
for (const n of ["find", "getfieldk", "getfield", "setfield", "getlocalfield"]) OP_CLASS_OF[n] = "field";
// Module lookups (PM.v, Toybox.System.getTimer) cost about twice a field.
for (const n of ["findfield", "getmodule"]) OP_CLASS_OF[n] = "module";
OP_CLASS_OF.instanceof = "instanceof";
for (const n of ["call", "callself0", "pushself"]) OP_CLASS_OF[n] = "call";
// Only calls into app code run these: a bytecode call costs ~2x a native one.
for (const n of ["return", "args", "argsreserve"]) OP_CLASS_OF[n] = "frame";
for (const n of ["getindex", "setindex"]) OP_CLASS_OF[n] = "array";
// Filling a new array literal ([a, b, c]) is cheaper than an indexed store.
OP_CLASS_OF.setindexkeep = "arrayInit";
for (const n of ["newarray", "newbytes", "newdict", "pushdict", "pushbytes", "newstring"]) OP_CLASS_OF[n] = "alloc";
// A constant array literal ([100, 300]) is a copy of one stored in the PRG.
OP_CLASS_OF.pusharray = "constArray";
OP_CLASS_OF.newobject = "object";
// getfieldk on a Number etc. (switch cases compile to k.equals(x)): see OP_GETFIELDK_PRIM.
OP_CLASS_OF.getfieldkprim = "primMethod";
export const OP_CLASSES = ["simple", "field", "call", "frame", "array", "arrayInit", "alloc", "constArray", "object", "module", "instanceof", "primMethod"] as const;
export const opClass = (op: number) => OP_CLASS_OF[OP_NAMES[op] ?? ""] ?? "simple";
