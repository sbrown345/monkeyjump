export function recall<T>(key: string, read: (saved: string) => T, otherwise: T): T {
  try {
    const saved = localStorage.getItem(key);
    return saved === null ? otherwise : read(saved);
  } catch {
    return otherwise;
  }
}

export function remember(key: string, text: () => string): boolean {
  try {
    localStorage.setItem(key, text());
    return true;
  } catch {
    // A sandboxed or private page has no localStorage; the app still runs.
    return false;
  }
}
