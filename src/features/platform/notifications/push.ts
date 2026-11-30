import { api, apiFetch } from "@/shared/api/client";

// The installable app (service worker) and push notifications on this device.
//
// The service worker (public/sw.js) is registered once at start-up. Push is per device and opt-in: the staff
// member turns it on from the bell, the browser asks for permission, Firebase gives this browser a token, and
// the token is saved against the signed-in user (POST /api/notifications/push-tokens). The Firebase web
// settings come from the API (GET /api/notifications/push-config), so nothing about Firebase is built in.

const TOKEN_KEY = "gp-push-token";

export interface PushConfig {
  enabled: boolean;
  reason?: string;
  firebase?: { apiKey: string; authDomain: string; projectId: string; messagingSenderId: string; appId: string };
  vapidKey?: string;
}

export type PushState = "unsupported" | "unavailable" | "denied" | "off" | "on";

export function registerServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  const register = () =>
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((err) => console.warn("Service worker registration failed", err));
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}

const browserSupportsPush = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

let configPromise: Promise<PushConfig> | null = null;
export function loadPushConfig(force = false): Promise<PushConfig> {
  if (force || !configPromise) {
    configPromise = api.get<PushConfig>("/api/notifications/push-config").catch((err) => {
      configPromise = null;
      throw err;
    });
  }
  return configPromise;
}

async function firebaseMessaging(config: PushConfig) {
  const [{ initializeApp, getApps }, messagingModule] = await Promise.all([import("firebase/app"), import("firebase/messaging")]);
  if (!(await messagingModule.isSupported())) return null;
  const app = getApps().find((a) => a.name === "gp-push") ?? initializeApp(config.firebase!, "gp-push");
  return { messaging: messagingModule.getMessaging(app), ...messagingModule };
}

/** Where push stands on this device for the signed-in user. */
export async function pushState(): Promise<PushState> {
  if (!browserSupportsPush()) return "unsupported";
  const config = await loadPushConfig().catch(() => null);
  if (!config?.enabled) return "unavailable";
  if (Notification.permission === "denied") return "denied";
  return Notification.permission === "granted" && localStorage.getItem(TOKEN_KEY) ? "on" : "off";
}

/** Gets this browser's FCM token and saves it for the signed-in user. Returns the token, or null. */
async function syncToken(config: PushConfig): Promise<string | null> {
  const fb = await firebaseMessaging(config);
  if (!fb) return null;
  const registration = await navigator.serviceWorker.ready;
  const token = await fb.getToken(fb.messaging, { vapidKey: config.vapidKey, serviceWorkerRegistration: registration });
  if (!token) return null;
  await api.post("/api/notifications/push-tokens", { token, platform: "web" });
  localStorage.setItem(TOKEN_KEY, token);
  return token;
}

/** Turns push on for this device (asks the browser's permission first). Throws with a message to show. */
export async function enablePush(): Promise<void> {
  if (!browserSupportsPush()) throw new Error("This browser can't receive push notifications.");
  const config = await loadPushConfig(true);
  if (!config.enabled) throw new Error(config.reason || "Push notifications are not set up on the server.");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notifications are blocked for this site. Allow them in the browser's site settings, then try again.");
  if (!(await syncToken(config))) throw new Error("This browser couldn't register for push notifications.");
}

/** Turns push off for this device. */
export async function disablePush(): Promise<void> {
  const token = localStorage.getItem(TOKEN_KEY);
  localStorage.removeItem(TOKEN_KEY);
  if (!token) return;
  await apiFetch("/api/notifications/push-tokens", { method: "DELETE", body: { token } }).catch(() => undefined);
  try {
    const config = await loadPushConfig();
    const fb = config.enabled ? await firebaseMessaging(config) : null;
    if (fb) await fb.deleteToken(fb.messaging);
  } catch {
    // The server no longer has the token, which is what matters.
  }
}

/**
 * After sign-in: if push was on for this device, re-save the token for whoever is signed in now (tokens rotate,
 * and another staff member may have used this browser before). Quiet on failure.
 */
export async function refreshPushToken(): Promise<void> {
  if (!browserSupportsPush() || Notification.permission !== "granted" || !localStorage.getItem(TOKEN_KEY)) return;
  try {
    const config = await loadPushConfig();
    if (config.enabled) await syncToken(config);
  } catch (err) {
    console.warn("Refreshing the push token failed", err);
  }
}

/** Before signing out: stop this device getting the leaving user's pushes, but remember push was on. */
export async function detachPushToken(): Promise<void> {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) await apiFetch("/api/notifications/push-tokens", { method: "DELETE", body: { token } }).catch(() => undefined);
}
