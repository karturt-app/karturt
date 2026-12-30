"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  LoaderCircle,
  Send,
  Smartphone,
  X,
} from "lucide-react";

type PushClientState =
  | "checking"
  | "unsupported"
  | "ios-install-required"
  | "unconfigured"
  | "denied"
  | "inactive"
  | "active";

const DISMISS_BANNER_KEY = "portal-rt05:push-banner-dismissed:v1";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(new ArrayBuffer(rawData.length));
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function isIosNonStandalone(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isIos = /iPad|iPhone|iPod/i.test(ua);
  const standalone =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return isIos && !standalone;
}

function supportsWebPush(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

function usePortalPush() {
  const [state, setState] = useState<PushClientState>("checking");
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [deviceCount, setDeviceCount] = useState<number>(0);
  const [busy, setBusy] = useState<boolean>(false);
  const [testing, setTesting] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; text: string } | null>(
    null,
  );

  const fetchPushStatus = useCallback(async () => {
    if (typeof window === "undefined") {
      return { state: "checking" as PushClientState, publicKey: null, deviceCount: 0 };
    }
    if (isIosNonStandalone()) {
      return { state: "ios-install-required" as PushClientState, publicKey: null, deviceCount: 0 };
    }
    if (!supportsWebPush()) {
      return { state: "unsupported" as PushClientState, publicKey: null, deviceCount: 0 };
    }

    try {
      const res = await fetch("/api/push/subscription", {
        method: "GET",
        cache: "no-store",
        credentials: "same-origin",
      });
      const data = (await res.json().catch(() => null)) as {
        configured?: boolean;
        publicKey?: string | null;
        deviceCount?: number;
      } | null;

      if (!res.ok || !data?.configured || !data.publicKey) {
        return { state: "unconfigured" as PushClientState, publicKey: null, deviceCount: 0 };
      }

      const nextDeviceCount = typeof data.deviceCount === "number" ? data.deviceCount : 0;

      if (Notification.permission === "denied") {
        return {
          state: "denied" as PushClientState,
          publicKey: data.publicKey,
          deviceCount: nextDeviceCount,
        };
      }

      const registration = await navigator.serviceWorker.getRegistration("/");
      const existingSub = registration ? await registration.pushManager.getSubscription() : null;
      return {
        state: (existingSub ? "active" : "inactive") as PushClientState,
        publicKey: data.publicKey,
        deviceCount: nextDeviceCount,
      };
    } catch {
      return { state: "inactive" as PushClientState, publicKey: null, deviceCount: 0 };
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    const apply = () => {
      void fetchPushStatus().then((next) => {
        if (!mounted) return;
        setPublicKey(next.publicKey);
        setDeviceCount(next.deviceCount);
        setState(next.state);
      });
    };
    apply();
    window.addEventListener("portal-push-updated", apply);
    return () => {
      mounted = false;
      window.removeEventListener("portal-push-updated", apply);
    };
  }, [fetchPushStatus]);

  const enablePush = useCallback(async () => {
    if (!publicKey || !supportsWebPush()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "inactive");
        setFeedback({
          kind: "error",
          text:
            permission === "denied"
              ? "Izin notifikasi ditolak di browser. Buka pengaturan situs (ikon gembok di alamat web) untuk mengizinkan."
              : "Izin notifikasi belum disetujui.",
        });
        return;
      }

      const registration = await navigator.serviceWorker.register("/sw.js", {
        scope: "/",
        updateViaCache: "none",
      });
      await navigator.serviceWorker.ready;

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
      }

      const json = subscription.toJSON();
      const endpoint = json.endpoint ?? subscription.endpoint;
      const p256dh = json.keys?.p256dh;
      const auth = json.keys?.auth;
      if (!endpoint || !p256dh || !auth) {
        throw new Error("Browser belum menghasilkan kunci notifikasi yang lengkap.");
      }

      const saveRes = await fetch("/api/push/subscription", {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          endpoint,
          keys: { p256dh, auth },
        }),
      });
      const saveJson = (await saveRes.json().catch(() => null)) as {
        deviceCount?: number;
        message?: string;
      } | null;

      if (!saveRes.ok) {
        throw new Error(saveJson?.message ?? "Gagal menyimpan izin notifikasi.");
      }

      setDeviceCount(typeof saveJson?.deviceCount === "number" ? saveJson.deviceCount : 1);
      setState("active");
      setFeedback({
        kind: "success",
        text: "Notifikasi HP aktif! Info pengumuman, iuran & laporan langsung masuk ke layar.",
      });
      window.dispatchEvent(new Event("portal-push-updated"));
    } catch (err) {
      setFeedback({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "Notifikasi belum berhasil diaktifkan. Coba lagi sebentar.",
      });
    } finally {
      setBusy(false);
    }
  }, [publicKey]);

  const disablePush = useCallback(async () => {
    if (!supportsWebPush()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const registration = await navigator.serviceWorker.getRegistration("/");
      const subscription = registration ? await registration.pushManager.getSubscription() : null;
      if (subscription) {
        const endpoint = subscription.endpoint;
        await subscription.unsubscribe().catch(() => {});
        const delRes = await fetch("/api/push/subscription", {
          method: "DELETE",
          cache: "no-store",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ endpoint }),
        });
        const delJson = (await delRes.json().catch(() => null)) as { deviceCount?: number } | null;
        if (typeof delJson?.deviceCount === "number") {
          setDeviceCount(delJson.deviceCount);
        }
      }
      setState("inactive");
      setFeedback({
        kind: "success",
        text: "Notifikasi di perangkat ini sudah dimatikan.",
      });
      window.dispatchEvent(new Event("portal-push-updated"));
    } catch {
      setFeedback({
        kind: "error",
        text: "Gagal mematikan notifikasi. Coba muat ulang halaman.",
      });
    } finally {
      setBusy(false);
    }
  }, []);

  const sendTestPush = useCallback(async () => {
    setTesting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/push/test", {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
      });
      const json = (await res.json().catch(() => null)) as { message?: string } | null;
      if (!res.ok) {
        throw new Error(json?.message ?? "Tes notifikasi belum berhasil dikirim.");
      }
      setFeedback({
        kind: "success",
        text: json?.message ?? "Tes notifikasi dikirim! Cek bilah notifikasi HP/komputer kamu.",
      });
    } catch (err) {
      setFeedback({
        kind: "error",
        text: err instanceof Error ? err.message : "Tes notifikasi belum berhasil dikirim.",
      });
    } finally {
      setTesting(false);
    }
  }, []);

  return {
    state,
    deviceCount,
    busy,
    testing,
    feedback,
    setFeedback,
    enablePush,
    disablePush,
    sendTestPush,
  };
}

export function PortalPushBell() {
  const {
    state,
    deviceCount,
    busy,
    testing,
    feedback,
    setFeedback,
    enablePush,
    disablePush,
    sendTestPush,
  } = usePortalPush();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    function onDocClick(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const isActive = state === "active";
  const isDenied = state === "denied";

  return (
    <div className="push-bell-wrap" ref={containerRef}>
      <button
        type="button"
        className={`push-bell-btn${isActive ? " is-active" : ""}`}
        aria-label={isActive ? "Notifikasi HP aktif" : "Pengaturan notifikasi HP"}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={isActive ? "Notifikasi HP aktif" : "Aktifkan notifikasi HP"}
        onClick={() => {
          setOpen((prev) => !prev);
          setFeedback(null);
        }}
      >
        {isActive ? (
          <BellRing size={16} aria-hidden="true" />
        ) : isDenied ? (
          <BellOff size={16} aria-hidden="true" />
        ) : (
          <Bell size={16} aria-hidden="true" />
        )}
        {isActive && <span className="push-bell-dot" aria-hidden="true" />}
      </button>

      {open && (
        <div
          className="push-popover"
          role="dialog"
          aria-label="Pengaturan notifikasi HP"
        >
          <div className="push-popover-head">
            <div className="push-popover-title">
              <BellRing size={16} aria-hidden="true" />
              <strong>Notifikasi HP</strong>
            </div>
            <button
              type="button"
              className="push-popover-close"
              aria-label="Tutup panel notifikasi"
              onClick={() => setOpen(false)}
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>

          {state === "checking" && (
            <p className="push-popover-desc">Memeriksa status notifikasi perangkat...</p>
          )}

          {state === "active" && (
            <div className="push-popover-body">
              <p className="push-status-pill is-active">
                <CheckCircle2 size={14} aria-hidden="true" />
                <span>Aktif di perangkat ini{deviceCount > 1 ? ` (${deviceCount} perangkat)` : ""}</span>
              </p>
              <p className="push-popover-desc">
                Pengumuman RT, konfirmasi iuran, dan laporan warga akan langsung muncul di layar HP walau aplikasi ditutup.
              </p>
              <div className="push-popover-actions">
                <button
                  type="button"
                  className="button button--primary portal-inline-btn"
                  disabled={testing || busy}
                  onClick={sendTestPush}
                >
                  {testing ? (
                    <LoaderCircle size={15} className="spinner" aria-hidden="true" />
                  ) : (
                    <Send size={14} aria-hidden="true" />
                  )}
                  <span>{testing ? "Mengirim..." : "Kirim tes"}</span>
                </button>
                <button
                  type="button"
                  className="button button--secondary portal-inline-btn"
                  disabled={busy || testing}
                  onClick={disablePush}
                >
                  <BellOff size={14} aria-hidden="true" />
                  <span>Matikan</span>
                </button>
              </div>
            </div>
          )}

          {state === "inactive" && (
            <div className="push-popover-body">
              <p className="push-popover-desc">
                Nyalakan notifikasi agar info pengumuman RT, status pembayaran iuran, dan laporan warga langsung masuk ke layar HP.
              </p>
              <button
                type="button"
                className="button button--primary push-popover-full-btn"
                disabled={busy}
                onClick={enablePush}
              >
                {busy ? (
                  <LoaderCircle size={15} className="spinner" aria-hidden="true" />
                ) : (
                  <BellRing size={15} aria-hidden="true" />
                )}
                <span>{busy ? "Mengaktifkan..." : "Aktifkan Notifikasi HP"}</span>
              </button>
            </div>
          )}

          {state === "ios-install-required" && (
            <div className="push-popover-body">
              <p className="push-popover-desc">
                <Smartphone size={14} aria-hidden="true" /> Khusus iPhone: ketuk tombol <strong>Bagikan (Share)</strong> di Safari → pilih <strong>Tambah ke Layar Utama</strong>, lalu buka dari ikon RT.05 untuk menyalakan notifikasi.
              </p>
            </div>
          )}

          {state === "denied" && (
            <div className="push-popover-body">
              <p className="push-popover-desc">
                Izin notifikasi sedang diblokir browser. Ketuk ikon gembok di sebelah alamat web → ubah <strong>Notifikasi</strong> menjadi <strong>Izinkan</strong>, lalu muat ulang halaman.
              </p>
            </div>
          )}

          {state === "unsupported" && (
            <div className="push-popover-body">
              <p className="push-popover-desc">
                Browser ini belum mendukung notifikasi push. Buka lewat Chrome/Edge di Android atau Safari PWA di iPhone (iOS 16.4+).
              </p>
            </div>
          )}

          {state === "unconfigured" && (
            <div className="push-popover-body">
              <p className="push-popover-desc">
                Layanan notifikasi HP sedang disiapkan pengelola server.
              </p>
            </div>
          )}

          {feedback && (
            <p className={`push-feedback ${feedback.kind === "success" ? "is-success" : "is-error"}`}>
              {feedback.text}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function PortalPushPromptBanner() {
  const { state, busy, feedback, enablePush } = usePortalPush();
  const [dismissed, setDismissed] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        setDismissed(window.localStorage.getItem(DISMISS_BANNER_KEY) === "1");
      } catch {
        setDismissed(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  if (dismissed || state !== "inactive") return null;

  function handleDismiss() {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_BANNER_KEY, "1");
    } catch {
      // Ignore storage errors in private browsing mode.
    }
  }

  return (
    <div className="push-prompt-banner" role="region" aria-label="Ajakan aktifkan notifikasi HP">
      <div className="push-prompt-icon" aria-hidden="true">
        <BellRing size={19} />
      </div>
      <div className="push-prompt-copy">
        <strong>Nyalakan notifikasi HP</strong>
        <p>
          Biar pengumuman RT, status transfer iuran, dan laporan warga langsung muncul di layar HP kamu.
        </p>
        {feedback && (
          <p className={`push-feedback ${feedback.kind === "success" ? "is-success" : "is-error"}`}>
            {feedback.text}
          </p>
        )}
      </div>
      <div className="push-prompt-actions">
        <button
          type="button"
          className="button button--primary portal-inline-btn"
          disabled={busy}
          onClick={enablePush}
        >
          {busy ? (
            <LoaderCircle size={15} className="spinner" aria-hidden="true" />
          ) : (
            <BellRing size={15} aria-hidden="true" />
          )}
          <span>{busy ? "Mengaktifkan..." : "Aktifkan"}</span>
        </button>
        <button
          type="button"
          className="push-popover-close"
          aria-label="Nanti saja"
          title="Nanti saja"
          onClick={handleDismiss}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
