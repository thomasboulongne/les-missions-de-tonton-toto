// Push notifications. vite-plugin-pwa imports this file into the generated
// service worker (see `importScripts` in vite.config.ts).

const API = "/.netlify/functions";

function readPayload(event) {
  if (!event.data) return {};
  try {
    return event.data.json();
  } catch {
    return { body: event.data.text() };
  }
}

self.addEventListener("push", (event) => {
  const data = readPayload(event);

  event.waitUntil(
    Promise.all([
      // Every push must show a notification: Safari revokes the
      // subscription of sites that push silently.
      self.registration.showNotification(data.title || "Tonton Toto", {
        body: data.body || "Tu as un nouveau message !",
        icon: "/pwa-192x192.png",
        // Android shows only the badge's shape, in the status bar: the
        // mascot's outline (native/make-icon-sources.mjs).
        badge: "/badge-96x96.png",
        // A newer notification about the same thing replaces the older one.
        tag: data.tag || undefined,
        data: { url: data.url || "/" },
      }),
      // A dot on the app icon until the app is opened.
      self.navigator.setAppBadge
        ? self.navigator.setAppBadge().catch(() => {})
        : Promise.resolve(),
      // Open windows refresh right away instead of waiting for a reload.
      self.clients
        .matchAll({ type: "window", includeUncontrolled: true })
        .then((windows) => {
          for (const client of windows) {
            client.postMessage({ type: "tonton:push", url: data.url || "/" });
          }
        }),
    ]),
  );
});

// Tapping a notification opens the page it is about, reusing an open window.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(
    event.notification.data?.url || "/",
    self.location.origin,
  );

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      let client = windows.find(
        (w) => new URL(w.url).origin === self.location.origin,
      );
      if (!client) {
        await self.clients.openWindow(target.href);
        return;
      }
      try {
        client = (await client.focus()) || client;
      } catch {
        // Some browsers refuse to focus; still show the right page.
      }
      if (new URL(client.url).pathname !== target.pathname) {
        try {
          await client.navigate(target.href);
        } catch {
          // Windows this worker doesn't control can't be navigated.
          await self.clients.openWindow(target.href);
        }
      }
    })(),
  );
});

// The browser can renew a subscription on its own; tell the server about
// the new one so notifications keep arriving. The old endpoint lets the
// server keep the device's role (Thomas's notifications or his nephew's).
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      let subscription = event.newSubscription;
      if (!subscription) {
        const response = await fetch(`${API}/vapid-public-key`);
        if (!response.ok) return;
        const { publicKey } = await response.json();
        subscription = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: publicKey,
        });
      }
      await fetch(`${API}/push-subscriptions`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...subscription.toJSON(),
          previous_endpoint: event.oldSubscription?.endpoint,
        }),
      });
    })().catch(() => {}),
  );
});
