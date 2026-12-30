/* Portal RT.05 Push-Only Service Worker
 * Intentionally does NOT cache HTML/JS/CSS responses so PWA users always
 * receive new versions immediately without needing to reinstall or clear cache.
 */

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {
    title: "Portal RT.05",
    body: "Ada informasi terbaru dari RT.05.",
    url: "/app",
    tag: "portal-rt05",
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === "object") {
        if (typeof parsed.title === "string" && parsed.title.trim()) {
          payload.title = parsed.title.trim();
        }
        if (typeof parsed.body === "string" && parsed.body.trim()) {
          payload.body = parsed.body.trim();
        }
        if (typeof parsed.url === "string" && parsed.url.startsWith("/")) {
          payload.url = parsed.url;
        }
        if (typeof parsed.tag === "string" && parsed.tag.trim()) {
          payload.tag = parsed.tag.trim();
        }
      }
    } catch {
      const fallbackText = event.data.text();
      if (fallbackText && fallbackText.trim()) {
        payload.body = fallbackText.trim();
      }
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/pwa/rt05-192.png",
      badge: "/pwa/rt05-192.png",
      tag: payload.tag,
      renotify: true,
      vibrate: [120, 60, 120],
      data: { url: payload.url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetPath =
    event.notification.data &&
    typeof event.notification.data.url === "string" &&
    event.notification.data.url.startsWith("/")
      ? event.notification.data.url
      : "/app";

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        const targetUrl = new URL(targetPath, self.location.origin).href;
        for (const client of clientList) {
          if (client.url.startsWith(self.location.origin) && "focus" in client) {
            if ("navigate" in client && client.url !== targetUrl) {
              return client.navigate(targetUrl).then((navigated) => (navigated ?? client).focus());
            }
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      }),
  );
});
