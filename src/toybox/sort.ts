type Compare<T> = (a: T, b: T) => number;

const RUN = 7;

// Array.sort, asking the comparator about the same pairs in the same order as Garmin's simulator, whichever
// comparator the app passes. Worked out from what comparators logged there: fixtures/semantics sort.trace.
export function sortStable<T>(items: T[], compare: Compare<T>): void {
  const middle = Math.ceil(items.length / 2);
  const left = sortHalf(items.slice(0, middle), compare), right = sortHalf(items.slice(middle), compare);
  const sorted = left.length <= right.length ? mergeFromFront(left, right, compare) : mergeFromBack(left, right, compare);
  items.splice(0, items.length, ...sorted);
}

function sortHalf<T>(items: T[], compare: Compare<T>): T[] {
  let runs: T[][] = [];
  for (let i = 0; i < items.length; i += RUN) runs.push(insertionSort(items.slice(i, i + RUN), compare));
  while (runs.length > 1) {
    const merged: T[][] = [];
    for (let i = 0; i < runs.length; i += 2) merged.push(mergeFromFront(runs[i]!, runs[i + 1] ?? [], compare));
    runs = merged;
  }
  return runs[0] ?? [];
}

function insertionSort<T>(items: T[], compare: Compare<T>): T[] {
  const sorted = items.slice(0, 1);
  for (const item of items.slice(1)) {
    let at = 0;
    if (compare(item, sorted[0]!) >= 0) {
      at = sorted.length;
      while (compare(item, sorted[at - 1]!) < 0) at--;
    }
    sorted.splice(at, 0, item);
  }
  return sorted;
}

function mergeFromFront<T>(left: T[], right: T[], compare: Compare<T>): T[] {
  const out: T[] = [];
  let l = 0, r = 0;
  while (l < left.length && r < right.length) out.push(compare(right[r]!, left[l]!) < 0 ? right[r++]! : left[l++]!);
  return [...out, ...left.slice(l), ...right.slice(r)];
}

function mergeFromBack<T>(left: T[], right: T[], compare: Compare<T>): T[] {
  const out: T[] = [];
  let l = left.length, r = right.length;
  while (l > 0 && r > 0) out.push(compare(right[r - 1]!, left[l - 1]!) < 0 ? left[--l]! : right[--r]!);
  return [...left.slice(0, l), ...right.slice(0, r), ...out.reverse()];
}
