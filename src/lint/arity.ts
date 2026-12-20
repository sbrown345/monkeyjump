import { apiMember, signatureArity, type ApiIndex } from "../api/apimir.ts";
import type { BytecodeFunction } from "./bytecode.ts";
import type { Finding } from "./lint.ts";

// The compiler only checks argument counts when type checking is on; with
// `project.typecheck = 0` a wrong count reaches the watch, which stops the app
// with Not Enough / Too Many Arguments Error (fenix 9 Pro, onStop's
// Communications.disableConnection()).
export function lintArity(functions: BytecodeFunction[], api: ApiIndex, where: (pc: number) => string): Finding[] {
  const scopeOf = nativeScopes(api);
  const out: Finding[] = [];
  for (const fn of functions) {
    for (const [pc, call] of fn.calls) {
      if (!call.native || call.argc === undefined) continue;
      const dot = call.native.lastIndexOf(".");
      const scope = scopeOf(call.native.slice(0, dot));
      const name = call.native.slice(dot + 1);
      const sig = scope && apiMember(api, scope, name)?.signature;
      const want = sig ? signatureArity(sig) : undefined;
      if (want === undefined || want === call.argc) continue;
      out.push({
        severity: "error",
        rule: "arity",
        at: where(pc),
        message: `${scope}.${name} takes ${want} argument${want === 1 ? "" : "s"}, called with ${call.argc}: the watch stops the app with ${call.argc < want ? "Not Enough Arguments Error. Pass null for an argument you don't need." : "Too Many Arguments Error."}`,
      });
    }
  }
  return out;
}

// The bytecode names a native by its module path ("Math", "Graphics") or by
// its bare class name ("Dc", "String").
function nativeScopes(api: ApiIndex): (owner: string) => string | undefined {
  const byClass = new Map<string, string | null>();
  for (const path of Object.keys(api.scopes)) {
    const last = path.slice(path.lastIndexOf(".") + 1);
    byClass.set(last, byClass.has(last) ? null : path);
  }
  return (owner) => {
    if (Object.hasOwn(api.scopes, `Toybox.${owner}`)) return `Toybox.${owner}`;
    if (Object.hasOwn(api.scopes, `Toybox.Lang.${owner}`)) return `Toybox.Lang.${owner}`;
    return byClass.get(owner) ?? undefined;
  };
}
