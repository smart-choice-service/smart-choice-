// Singleton SSE client for `/api/events`.
// Replaces 8 independent EventSource connections across stores and components
// so the browser maintains at most ONE persistent SSE stream.

type SseListener = (event: MessageEvent) => void;

const listenersByEvent = new Map<string, Set<SseListener>>();
const attachedDomHandlers = new Map<string, (ev: Event) => void>();
let sharedEs: EventSource | null = null;
let lifecycleListenersBound = false;

function getTotalListenerCount(): number {
  let count = 0;
  for (const set of listenersByEvent.values()) {
    count += set.size;
  }
  return count;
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
    sharedEs.close();
  } catch {
    // ignore
  }
  sharedEs = null;
}

function ensureSharedEventSource(): void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') return;
  if (getTotalListenerCount() === 0) return;

  if (!lifecycleListenersBound) {
    lifecycleListenersBound = true;
    window.addEventListener('pagehide', () => {
      closeSharedEventSource();
    });
    window.addEventListener('pageshow', () => {
      if (getTotalListenerCount() > 0 && !sharedEs) {
        ensureSharedEventSource();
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
    for (const eventName of listenersByEvent.keys()) {
      attachEventToSource(es, eventName);
    }
  } catch {
    sharedEs = null;
  }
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
    if (getTotalListenerCount() === 0) {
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
