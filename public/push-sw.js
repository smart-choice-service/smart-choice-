/* Smart Choice High-Priority WhatsApp-Style Service Worker Push Handler */

self.addEventListener('install', () => {
  const scope = (self.registration && self.registration.scope) || '';
  if (scope.includes('/push-sw/') && typeof self.skipWaiting === 'function') {
    self.skipWaiting();
  }
});

self.addEventListener('message', (event) => {
  if (
    event &&
    event.data &&
    event.data.type === 'SKIP_WAITING' &&
    typeof self.skipWaiting === 'function'
  ) {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  if (self.clients && typeof self.clients.claim === 'function') {
    event.waitUntil(self.clients.claim());
  }
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    try {
      data = { body: event.data ? event.data.text() : '' };
    } catch {
      data = {};
    }
  }

  const orderId = String(data.orderId || `ORD-${Date.now()}`);
  const serviceId = String(data.serviceId || '');
  const title = String(data.title || '🔔 Naya Order Aaya Hai!');
  const body = String(
    data.body || 'New partner order waiting! Tap now to view and accept.'
  );
  const soundEnabled = data.soundEnabled !== false;
  const targetUrl = String(data.url || '/');

  const notifOptions = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: `sc-order-${orderId}`,
    renotify: true,
    requireInteraction: true,
    silent: !soundEnabled,
    vibrate: soundEnabled ? [600, 150, 600, 150, 600, 150, 800] : [200, 100, 200],
    sound: soundEnabled ? String(data.soundUrl || '/assets/iphone_bell.wav') : undefined,
    timestamp: Number(data.timestamp) || Date.now(),
    data: {
      orderId,
      serviceId,
      url: targetUrl,
      isTest: Boolean(data.isTest),
      soundEnabled,
    },
    actions: [
      { action: 'accept', title: '⚡ Open & Accept' },
      { action: 'view', title: 'View Queue' },
    ],
  };

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, notifOptions),
      self.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then((clientList) => {
          for (const client of clientList) {
            try {
              client.postMessage({
                type: 'NEW_ORDER_PUSH',
                payload: {
                  ...data,
                  orderId,
                  serviceId,
                  soundEnabled,
                },
              });
            } catch {
              // ignore client postMessage failure
            }
          }
        })
        .catch(() => {}),
    ])
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const notifData = (event.notification && event.notification.data) || {};
  const orderId = String(notifData.orderId || '');
  const serviceId = String(notifData.serviceId || '');
  const targetUrl = String(notifData.url || '/');
  const action = String(event.action || 'open');

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          try {
            if ('focus' in client) {
              void client.focus();
            }
            client.postMessage({
              type: 'OPEN_PARTNER_ORDER_FROM_PUSH',
              action,
              orderId,
              serviceId,
            });
            return;
          } catch {
            // continue to next client
          }
        }
        if (self.clients && typeof self.clients.openWindow === 'function') {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
