// Singleton SSE client for `/api/events`.
// Maintains at most ONE persistent SSE stream with automatic reconnect,
// stall/error recovery, and lifecycle callbacks so listeners catch up after drops.

type SseListener = (event: MessageEvent) => void;
type SseLifecycleListener = (info: { isReconnect: boolean }) => void;

const listenersByEvent = new Map<string, Set<SseListener>>();
const lifecycleOpenListeners = new Set<SseLifecycleListener>();
const attachedDomHandlers = new Map<string, (ev: Event) => void>();
let sharedEs: EventSource | null = null;
let lifecycleListenersBound = false;
let reconnectTimer: number | null = null;
let reconnectAttempt = 0;
let hasOpenedOnce = false;
let attachedBaseListenersEs: EventSource | null = null;

function getTotalListenerCount(): number {
  let count = 0;
  for (const set of listenersByEvent.values()) {
    count += set.size;
  }
  return count;
}

function clearReconnectTimer(): void {
  if (reconnectTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function notifyLifecycleOpen(isReconnect: boolean): void {
  for (const fn of Array.from(lifecycleOpenListeners)) {
    try {
      fn({ isReconnect });
    } catch {
      // isolate lifecycle listener errors
    }
  }
}

function scheduleReconnect(): void {
  if (typeof window === 'undefined') return;
  if (getTotalListenerCount() === 0 && lifecycleOpenListeners.size === 0) return;
  if (reconnectTimer !== null) return;
  const delayMs = Math.min(20_000, Math.round(1500 * Math.pow(1.6, reconnectAttempt)));
  reconnectAttempt = Math.min(reconnectAttempt + 1, 6);
  reconnectTimer = window.setTimeout(() => {
    reconnectTimer = null;
    ensureSharedEventSource();
  }, delayMs);
}

function attachEventToSource(es: EventSource, eventName: string): void {
  if (attachedDomHandlers.has(eventName)) return;
  const domHandler = (ev: Event) => {
    const set = listenersByEvent.get(eventName);
    if (!set || set.size === 0) return;
    const msgEv = ev as MessageEvent;
    for (const fn of Array.from(set)) {
      try {
        fn(msgEv);
      } catch {
        // isolate subscriber errors
      }
    }
  };
  attachedDomHandlers.set(eventName, domHandler);
  es.addEventListener(eventName, domHandler);
}

function closeSharedEventSource(): void {
  clearReconnectTimer();
  if (!sharedEs) return;
  for (const [eventName, handler] of attachedDomHandlers.entries()) {
    try {
      sharedEs.removeEventListener(eventName, handler);
    } catch {
      // ignore
    }
  }
  attachedDomHandlers.clear();
  try {
    sharedEs.onopen = null;
    sharedEs.onerror = null;
    sharedEs.close();
  } catch {
    // ignore
  }
  attachedBaseListenersEs = null;
  sharedEs = null;
}

function ensureSharedEventSource(): void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') return;
  if (getTotalListenerCount() === 0 && lifecycleOpenListeners.size === 0) return;

  if (!lifecycleListenersBound) {
    lifecycleListenersBound = true;
    window.addEventListener('pagehide', () => {
      closeSharedEventSource();
    });
    window.addEventListener('pageshow', () => {
      if (getTotalListenerCount() > 0 || lifecycleOpenListeners.size > 0) {
        reconnectAttempt = 0;
        ensureSharedEventSource();
      }
    });
    window.addEventListener('online', () => {
      if (getTotalListenerCount() > 0 || lifecycleOpenListeners.size > 0) {
        reconnectAttempt = 0;
        if (!sharedEs || sharedEs.readyState === EventSource.CLOSED) {
          ensureSharedEventSource();
        } else {
          notifyLifecycleOpen(true);
        }
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      if (getTotalListenerCount() > 0 || lifecycleOpenListeners.size > 0) {
        if (!sharedEs || sharedEs.readyState === EventSource.CLOSED) {
          reconnectAttempt = 0;
          ensureSharedEventSource();
        }
      }
    });
  }

  if (sharedEs && sharedEs.readyState !== EventSource.CLOSED) return;
  if (sharedEs) {
    closeSharedEventSource();
  }

  try {
    const es = new EventSource('/api/events');
    sharedEs = es;
    if (attachedBaseListenersEs !== es) {
      attachedBaseListenersEs = es;
      es.onopen = () => {
        const isReconnect = hasOpenedOnce;
        hasOpenedOnce = true;
        reconnectAttempt = 0;
        clearReconnectTimer();
        notifyLifecycleOpen(isReconnect);
      };
      es.onerror = () => {
        if (es.readyState === EventSource.CLOSED) {
          if (sharedEs === es) {
            closeSharedEventSource();
          }
          scheduleReconnect();
        }
      };
    }
    for (const eventName of listenersByEvent.keys()) {
      attachEventToSource(es, eventName);
    }
  } catch {
    sharedEs = null;
    scheduleReconnect();
  }
}

export function subscribeSseReconnect(handler: SseLifecycleListener): () => void {
  if (typeof window === 'undefined') return () => {};
  lifecycleOpenListeners.add(handler);
  ensureSharedEventSource();
  return () => {
    lifecycleOpenListeners.delete(handler);
    if (getTotalListenerCount() === 0 && lifecycleOpenListeners.size === 0) {
      closeSharedEventSource();
    }
  };
}

export function subscribeSseEvent(eventName: string, handler: SseListener): () => void {
  if (typeof window === 'undefined') return () => {};
  let set = listenersByEvent.get(eventName);
  if (!set) {
    set = new Set<SseListener>();
    listenersByEvent.set(eventName, set);
  }
  set.add(handler);
  ensureSharedEventSource();
  if (sharedEs) {
    attachEventToSource(sharedEs, eventName);
  }

  return () => {
    const currentSet = listenersByEvent.get(eventName);
    if (currentSet) {
      currentSet.delete(handler);
      if (currentSet.size === 0) {
        listenersByEvent.delete(eventName);
        if (sharedEs) {
          const domHandler = attachedDomHandlers.get(eventName);
          if (domHandler) {
            try {
              sharedEs.removeEventListener(eventName, domHandler);
            } catch {
              // ignore
            }
            attachedDomHandlers.delete(eventName);
          }
        }
      }
    }
    if (getTotalListenerCount() === 0 && lifecycleOpenListeners.size === 0) {
      closeSharedEventSource();
    }
  };
}

export function subscribeSseEvents(handlers: Record<string, SseListener>): () => void {
  const unsubs = Object.entries(handlers).map(([eventName, fn]) =>
    subscribeSseEvent(eventName, fn)
  );
  return () => {
    for (const unsub of unsubs) {
      unsub();
    }
  };
}
