import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/shared/api/client";
import { disablePush, enablePush, pushState, refreshPushToken, type PushState } from "./push";
import "./notifications.css";

// The bell in the top bar: the signed-in staff member's in-app notifications (GET /api/notifications), an
// unread badge that refreshes every minute, on focus, and the moment a push arrives, and the switch for push
// notifications on this device.

export interface StaffNotification {
  id: number;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  read: boolean;
  created_at: string;
}

interface ListResponse {
  data: StaffNotification[];
  has_more: boolean;
  unread: number;
}

const KEY = ["notifications"] as const;

function timeAgo(value: string) {
  const at = new Date(value.includes("T") ? value : `${value.replace(" ", "T")}Z`).getTime();
  if (Number.isNaN(at)) return "";
  const s = Math.max(0, Math.round((Date.now() - at) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d ago`;
  return new Date(at).toLocaleDateString();
}

/** An API link (a path, or a full URL on any origin) as a path in this app. */
function appPath(link: string) {
  try {
    const u = new URL(link, window.location.origin);
    return u.pathname + u.search + u.hash;
  } catch {
    return "/";
  }
}

const PUSH_LABEL: Record<PushState, string> = {
  unsupported: "This browser can't receive push notifications.",
  unavailable: "Push notifications aren't set up on the server.",
  denied: "Notifications are blocked for this site in the browser settings.",
  off: "Push notifications are off on this device.",
  on: "Push notifications are on for this device.",
};

export function NotificationBell() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [push, setPush] = useState<PushState | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushError, setPushError] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const unread = useQuery({
    queryKey: [...KEY, "unread"],
    queryFn: () => api.get<{ unread: number }>("/api/notifications/unread-count"),
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });

  const setUnread = (count: number) => queryClient.setQueryData([...KEY, "unread"], { unread: count });

  const list = useQuery({
    queryKey: [...KEY, "list"],
    queryFn: async () => {
      const res = await api.get<ListResponse>("/api/notifications?limit=20");
      setUnread(res.unread);
      return res;
    },
    enabled: open,
  });

  // A closed panel's list is dropped rather than left stale; it loads fresh when the panel opens.
  const refresh = () => {
    queryClient.removeQueries({ queryKey: [...KEY, "list"], type: "inactive" });
    return queryClient.invalidateQueries({ queryKey: KEY });
  };

  // A push (or a click on one) reaches open tabs through the service worker.
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === "gp-push") refresh();
      if (event.data?.type === "gp-open" && event.data.link) {
        refresh();
        navigate(appPath(event.data.link));
      }
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate]);

  // Signed in on this device: keep its push token pointed at this user.
  useEffect(() => {
    refreshPushToken().finally(() => pushState().then(setPush));
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!wrapRef.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  async function openNotification(n: StaffNotification) {
    setOpen(false);
    if (!n.read) {
      const res = await api.post<{ unread: number }>(`/api/notifications/${n.id}/read`).catch(() => null);
      if (res) setUnread(res.unread);
      // The list is refetched the next time the panel opens.
      queryClient.removeQueries({ queryKey: [...KEY, "list"] });
    }
    if (n.link) navigate(appPath(n.link));
  }

  async function markAllRead() {
    await api.post("/api/notifications/read-all").catch(() => undefined);
    refresh();
  }

  async function togglePush() {
    setPushBusy(true);
    setPushError(null);
    try {
      if (push === "on") await disablePush();
      else await enablePush();
    } catch (err) {
      setPushError(err instanceof Error ? err.message : "Couldn't change push notifications.");
    } finally {
      setPush(await pushState());
      setPushBusy(false);
    }
  }

  const count = unread.data?.unread ?? 0;
  const items = list.data?.data ?? [];

  return (
    <div className="notif" ref={wrapRef}>
      <button
        type="button"
        className="btn-secondary btn-sm notif-button"
        aria-label={count ? `Notifications, ${count} unread` : "Notifications"}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {count > 0 && <span className="notif-badge">{count > 99 ? "99+" : count}</span>}
      </button>

      {open && (
        <div className="notif-panel" role="dialog" aria-label="Notifications">
          <div className="notif-head">
            <strong>Notifications</strong>
            {count > 0 && <button type="button" className="notif-link" onClick={markAllRead}>Mark all read</button>}
          </div>

          <div className="notif-list">
            {list.isLoading && <p className="notif-empty">Loading…</p>}
            {list.isError && <p className="notif-empty">Couldn't load notifications. <button type="button" className="notif-link" onClick={() => list.refetch()}>Try again</button></p>}
            {list.isSuccess && !items.length && <p className="notif-empty">You're all caught up.</p>}
            {items.map((n) => (
              <button key={n.id} type="button" className={`notif-item${n.read ? "" : " unread"}`} onClick={() => openNotification(n)}>
                <span className="notif-dot" aria-hidden="true" />
                <span className="notif-text">
                  <span className="notif-title">{n.title}</span>
                  {n.body && <span className="notif-body">{n.body}</span>}
                  <span className="notif-time">{timeAgo(n.created_at)}</span>
                </span>
              </button>
            ))}
          </div>

          {push && (
            <div className="notif-foot">
              <span>{PUSH_LABEL[push]}</span>
              {(push === "on" || push === "off") && (
                <button type="button" className="btn-secondary btn-sm" disabled={pushBusy} onClick={togglePush}>
                  {pushBusy ? "…" : push === "on" ? "Turn off" : "Turn on"}
                </button>
              )}
              {pushError && <span className="notif-error" role="alert">{pushError}</span>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
