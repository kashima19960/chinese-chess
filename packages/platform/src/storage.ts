export interface SafeStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function createSafeStorage(backend?: Storage | null): SafeStorage {
  const memory = new Map<string, string>();

  const resolveBackend = (): Storage | null => {
    if (backend !== undefined) {
      return backend;
    }
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        return window.localStorage;
      }
    } catch {
      return null;
    }
    return null;
  };

  return {
    getItem(key: string): string | null {
      const store = resolveBackend();
      if (store) {
        try {
          return store.getItem(key);
        } catch {
          // Fall through to in-memory cache
        }
      }
      return memory.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      memory.set(key, value);
      const store = resolveBackend();
      if (store) {
        try {
          store.setItem(key, value);
        } catch {
          // Ignore quota / private-browsing errors
        }
      }
    },
    removeItem(key: string): void {
      memory.delete(key);
      const store = resolveBackend();
      if (store) {
        try {
          store.removeItem(key);
        } catch {
          // Ignore storage errors
        }
      }
    },
  };
}
