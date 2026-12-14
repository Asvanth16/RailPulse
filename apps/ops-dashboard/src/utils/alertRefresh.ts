// Keep polling when the scheduler or socket is offline. If a cycle completes
// during an HTTP request, discard the older result and fetch once more.
export function startAlertRefresh<T>(
  subscribe: (refresh: () => void) => () => void,
  load: () => Promise<T>,
  onSuccess: (data: T) => void,
  onFailure: () => void,
) {
  let active = true;
  let pending = false;
  let running = false;
  let timer: ReturnType<typeof setTimeout>;

  async function refresh() {
    if (!active) return;
    if (running) {
      pending = true;
      return;
    }
    clearTimeout(timer);
    running = true;
    do {
      pending = false;
      try {
        const response = await load();
        if (active && !pending) onSuccess(response);
      } catch {
        if (active && !pending) onFailure();
      }
    } while (active && pending);
    running = false;
    if (active) timer = setTimeout(refresh, 30_000);
  }

  const unsubscribe = subscribe(refresh);
  void refresh();
  return () => {
    active = false;
    clearTimeout(timer);
    unsubscribe();
  };
}
