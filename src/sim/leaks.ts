import { type Fn, MDict, MMethod, MObj } from "../vm/values.ts";

type Visit = (to: unknown, field?: number) => void;
type Node = object;

export interface Leak {
  cycle: string;
  objects: Node[];
}

// The references Garmin's simulator counts (fixtures/leaks): a circle of them is never freed.
function countedRefs(v: Node, visit: Visit) {
  if (Array.isArray(v)) for (const x of v) visit(x);
  else if (v instanceof MDict) {
    for (const [k, x] of v.entries()) {
      visit(k);
      visit(x);
    }
  } else if (v instanceof MMethod) visit(v.self);
  else if (v instanceof MObj) {
    for (const [field, x] of v.f) visit(x, field);
    visit(v.nat?.layout);
    if (Array.isArray(v.nat?.items)) for (const x of v.nat.items) visit(x);
  }
}

// Also what a native object may point at, so nothing still in use is taken for a leak.
function possibleRefs(v: Node, visit: Visit) {
  countedRefs(v, visit);
  if (!(v instanceof MObj) || !v.nat || typeof v.nat !== "object") return;
  for (const x of Object.values(v.nat as Record<string, unknown>)) {
    if (x instanceof MObj || x instanceof MMethod || x instanceof MDict || Array.isArray(x)) visit(x);
  }
}

const isNode = (v: unknown): v is Node => Array.isArray(v) || v instanceof MObj || v instanceof MMethod || v instanceof MDict;

function reach(from: Iterable<unknown>, refs: typeof countedRefs, except?: Set<Node>): Set<Node> {
  const seen = new Set<Node>();
  const stack: Node[] = [];
  const visit: Visit = (v) => {
    if (!isNode(v) || seen.has(v) || except?.has(v)) return;
    seen.add(v);
    stack.push(v);
  };
  for (const v of from) visit(v);
  while (stack.length) refs(stack.pop()!, visit);
  return seen;
}

export function objectWithId(roots: Iterable<unknown>, id: number): MObj | undefined {
  for (const v of reach(roots, possibleRefs)) if (v instanceof MObj && v.id === id) return v;
  return undefined;
}

export class LeakFinder {
  // Dropped by the app and never freed, since the app started.
  readonly kept = new Set<Node>();
  private known: MObj[] = [];

  constructor(private fieldName: (id: number) => string) {}

  // Call with nothing running, or a value only a native's local holds looks dropped.
  check(roots: Iterable<unknown>, born: MObj[]): Leak[] {
    const live = reach(roots, possibleRefs);
    for (const v of this.kept) if (live.has(v)) this.kept.delete(v);
    const dropped = reach([...this.known, ...born, ...this.kept], countedRefs, live);
    this.known = [...live].filter((v) => v instanceof MObj);
    const counts = new Map<Node, number>();
    for (const v of dropped) countedRefs(v, (to) => isNode(to) && dropped.has(to) && counts.set(to, (counts.get(to) ?? 0) + 1));
    const freed = [...dropped].filter((v) => !counts.get(v));
    while (freed.length) {
      const v = freed.pop()!;
      dropped.delete(v);
      countedRefs(v, (to) => {
        if (!isNode(to) || !dropped.has(to)) return;
        const left = counts.get(to)! - 1;
        counts.set(to, left);
        if (!left) freed.push(to);
      });
    }
    const fresh = [...dropped].filter((v) => !this.kept.has(v));
    for (const v of fresh) this.kept.add(v);
    return fresh.length ? this.group(dropped, fresh) : [];
  }

  private group(leaked: Set<Node>, fresh: Node[]): Leak[] {
    const holder = new Map<Node, Node>();
    for (const v of leaked) countedRefs(v, (to) => isNode(to) && leaked.has(to) && !holder.has(to) && holder.set(to, v));
    const cycleOf = new Map<Node, string>();
    const groups = new Map<string, Node[]>();
    for (const v of fresh) {
      const path: Node[] = [], onPath = new Set<Node>();
      let at = v;
      while (!cycleOf.has(at) && !onPath.has(at)) {
        path.push(at);
        onPath.add(at);
        at = holder.get(at)!;
      }
      const cycle = cycleOf.get(at) ?? this.describe(path.slice(path.indexOf(at)), leaked);
      for (const p of path) cycleOf.set(p, cycle);
      const objects = groups.get(cycle);
      if (objects) objects.push(v);
      else groups.set(cycle, [v]);
    }
    return [...groups].map(([cycle, objects]) => ({ cycle, objects }));
  }

  private describe(cycle: Node[], leaked: Set<Node>): string {
    const names = cycle.filter((v) => v instanceof MObj).sort((a, b) => (a.cls.name < b.cls.name ? -1 : 1));
    const start = names[0] ?? cycle[0]!;
    const from = new Map<Node, { v: Node; field?: number }>();
    const queue = [start];
    for (let i = 0; i < queue.length && !from.has(start); i++) {
      const v = queue[i]!;
      countedRefs(v, (to, field) => {
        if (!isNode(to) || !leaked.has(to) || from.has(to)) return;
        from.set(to, { v, field });
        queue.push(to);
      });
    }
    const steps = [this.name(start)];
    let at = start;
    do {
      const step = from.get(at)!;
      steps.unshift(this.name(step.v) + (step.field === undefined ? "" : `.${this.fieldName(step.field)}`));
      at = step.v;
    } while (at !== start);
    return steps.join(" -> ");
  }

  private name(v: Node): string {
    if (v instanceof MObj) return v.cls.name;
    if (v instanceof MMethod) return `method(:${(v.fn as Fn).name})`;
    return Array.isArray(v) ? "an Array" : "a Dictionary";
  }
}
