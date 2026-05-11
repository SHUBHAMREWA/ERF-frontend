// ERF PWA Service Worker — Push Notifications + Background Sync

const CACHE_NAME = 'erf-sw-v2';

// ─── Install: skip waiting so new SW takes over immediately ───
self.addEventListener('install', (event) => {
  self.skipWaiting();
});

// ─── Activate: claim all clients immediately ───
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// ─── Push Notification Handler ─────────────────────────────────
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: '🚨 ERF Alert', body: event.data?.text() || 'New emergency!' };
  }

  const { title, body, icon, badge, tag } = data;

  const options = {
    body: body || 'New emergency rescue request received.',
    icon: icon || '/icons/icon-192x192.png',
    badge: badge || '/icons/icon-192x192.png',
    tag: tag || 'erf-alert',
    requireInteraction: true,            // stays visible until user acts
    silent: false,                       // allow system sound
    vibrate: [300, 100, 300, 100, 600],  // urgent SOS pattern
    timestamp: Date.now(),
    data: data.data || {},
    actions: [
      { action: 'open',    title: '📋 Open Dashboard' },
      { action: 'dismiss', title: '✖ Dismiss' },
    ],
  };

  event.waitUntil(
    Promise.all([
      // 1. Show OS notification
      self.registration.showNotification(title || '🚨 EMERGENCY REQUEST', options),

      // 2. Tell all open clients to play emergency sound
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
        clients.forEach((client) => {
          client.postMessage({
            type: 'PLAY_EMERGENCY_SOUND',
            payload: data,
          });
        });
      }),
    ])
  );
});

// ─── Notification Click ────────────────────────────────────────
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'dismiss') return;

  const targetUrl = event.notification.data?.url || '/erf/dashboard';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        // Focus existing tab if open
        for (const client of clientList) {
          if ('focus' in client) {
            client.navigate(targetUrl);
            return client.focus();
          }
        }
        // Open new window if browser was closed
        return self.clients.openWindow(targetUrl);
      })
  );
});

// ─── Push Subscription Change (re-subscribe if expired) ────────
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    self.registration.pushManager
      .subscribe({ userVisibleOnly: true })
      .then((newSubscription) => {
        // Notify the app to re-send subscription to backend
        return self.clients.matchAll().then((clients) => {
          clients.forEach((c) =>
            c.postMessage({ type: 'PUSH_SUBSCRIPTION_CHANGED', subscription: newSubscription })
          );
        });
      })
  );
});
