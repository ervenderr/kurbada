// Names and payloads are listed in PLAN.md under "Shared contract".
export function createEvents() {
  const listeners = new Map();
  return {
    on(name, fn) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name).add(fn);
      return () => listeners.get(name).delete(fn);
    },
    emit(name, payload) {
      listeners.get(name)?.forEach((fn) => fn(payload));
    },
  };
}
