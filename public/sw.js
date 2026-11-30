/* Green Pacific staff app service worker: makes the app installable (PWA), keeps the app shell working on a
 * flaky connection, and shows Firebase Cloud Messaging pushes.
 *
 * Caching
 *   - /assets/* (hashed build files) are cache-first: a file's name changes whenever its content does.
 *   - Page loads are network-first; when offline the last cached copy of the app shell is served.
 *   - API calls and anything cross-origin are never touched.
 *
 * Push
 *   The page subscribes with the Firebase JS SDK (getToken with this registration), so FCM delivers to this
 *   worker's `push` event. The payload is FCM's web push JSON: { notification: { title, body, icon },
 *   data: { link, type, ... }, fcmOptions: { link } }. The link is opened on this worker's own origin, so a
 *   misconfigured FRONTEND_ORIGIN on the API never sends staff somewhere else.
 *   Open tabs are told about every push ({ type: "gp-push" }) so their notification bell refreshes.
 */

const CACHE = "gp-staff-v1";
const SHELL = ["/", "/manifest.webmanifest", "/logo.png", "/icons/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).catch(() => undefined));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("gp-staff-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put("/", copy));
          }
          return res;
        })
        .catch(() => caches.match("/").then((hit) => hit || Response.error())),
    );
    return;
  }

  if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      })),
    );
  }
});

// ---- Push ----------------------------------------------------------------------------------------------------

/** A link from the API (absolute or a path) as a URL on this app's origin. */
function sameOriginLink(link) {
  if (!link) return "/";
  try {
    const u = new URL(link, self.location.origin);
    return u.pathname + u.search + u.hash;
  } catch {
    return "/";
  }
}

function readPayload(event) {
  if (!event.data) return {};
  try {
    return event.data.json();
  } catch {
    return { notification: { title: "Green Pacific", body: event.data.text() } };
  }
}

self.addEventListener("push", (event) => {
  const payload = readPayload(event);
  const n = payload.notification || {};
  const data = payload.data || {};
  const title = n.title || data.title || "Green Pacific";
  const link = sameOriginLink((payload.fcmOptions && payload.fcmOptions.link) || data.link);

  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    tabs.forEach((tab) => tab.postMessage({ type: "gp-push", title, body: n.body || "", link, data }));
    await self.registration.showNotification(title, {
      body: n.body || data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: data.type && data.entity_id ? `${data.type}:${data.entity_id}` : undefined,
      data: { link },
    });
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const link = (event.notification.data && event.notification.data.link) || "/";
  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const tab = tabs.find((t) => new URL(t.url).origin === self.location.origin);
    if (tab) {
      await tab.focus();
      // The app navigates itself, so React Router keeps its state (see usePushNavigation in the app).
      tab.postMessage({ type: "gp-open", link });
      return;
    }
    await self.clients.openWindow(link);
  })());
});
