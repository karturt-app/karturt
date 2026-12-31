"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  Cctv,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Info,
  LoaderCircle,
  MapPin,
  Maximize2,
  MessageSquareWarning,
  Minimize2,
  RefreshCw,
  Settings,
  Shield,
  X,
} from "lucide-react";
import { CctvLivePlayer, type CctvConnectionState } from "@/components/cctv-live-player";
import {
  filterVisibleCameras,
  pruneStaleLiveStates,
  resolveCameraUiStatus,
  summarizeAreaCameras,
} from "@/lib/cctv/camera-status";
import type { LiveCctvCamera, LiveCctvFeedResponse } from "@/lib/cctv/types";
import { readAutoLivePref, writeAutoLivePref } from "@/lib/cctv/hls-utils";
import { isSafeHttpUrl } from "@/lib/portal/format";
import type { PortalSettingsDto } from "@/lib/portal/types";

interface PortalCctvViewProps {
  settings: PortalSettingsDto;
  isChairman: boolean;
  isOfficial?: boolean;
}

const CCTV_TRIAL_NOTICE_KEY = "portal-rt05:cctv-trial-notice:v2";

function resolveAdminCctvUrl(rawUrl: string | null): string | null {
  if (!isSafeHttpUrl(rawUrl)) return null;
  try {
    return new URL("/admin", rawUrl).toString();
  } catch {
    return null;
  }
}

export function PortalCctvView({
  settings,
  isChairman,
  isOfficial = false,
}: PortalCctvViewProps) {
  const [cameras, setCameras] = useState<LiveCctvCamera[]>([]);
  const [upstreamOk, setUpstreamOk] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedArea, setSelectedArea] = useState<string>("all");
  const [onlyAvailable, setOnlyAvailable] = useState<boolean>(false);
  const [autoLive, setAutoLive] = useState<boolean>(false);
  const [fullscreenCameraId, setFullscreenCameraId] = useState<string | null>(null);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState<boolean>(false);
  const [liveStates, setLiveStates] = useState<Record<string, CctvConnectionState>>({});
  const [showTrialModal, setShowTrialModal] = useState<boolean>(false);
  const nativeFsEnteredRef = useRef<boolean>(false);
  const prevCamerasRef = useRef<LiveCctvCamera[]>([]);
  const fullscreenCameraIdRef = useRef<string | null>(null);

  useEffect(() => {
    fullscreenCameraIdRef.current = fullscreenCameraId;
  }, [fullscreenCameraId]);

  const sourceUrl = isSafeHttpUrl(settings.cctvUrl)
    ? settings.cctvUrl
    : "https://cctv-perumnas2.pages.dev";
  const adminCctvUrl = isOfficial ? resolveAdminCctvUrl(sourceUrl) : null;

  const fetchCameraFeed = useCallback(async () => {
    const response = await fetch("/api/cctv/cameras", {
      method: "GET",
      cache: "no-store",
      credentials: "same-origin",
    });
    const payload = (await response.json().catch(() => null)) as
      | LiveCctvFeedResponse
      | { message?: string }
      | null;

    if (!response.ok) {
      throw new Error(
        payload && "message" in payload && payload.message
          ? payload.message
          : "Daftar kamera belum dapat dimuat.",
      );
    }

    return payload as LiveCctvFeedResponse;
  }, []);

  const resetCardStateAfterFullscreen = useCallback(
    (closingId: string | null) => {
      if (!closingId || autoLive) return;
      setLiveStates((prev) => {
        const current = prev[closingId];
        if (!current || current === "error" || current === "offline" || current === "rtsp-unsupported") {
          return prev;
        }
        return { ...prev, [closingId]: "idle" };
      });
    },
    [autoLive],
  );

  const handleManualRefresh = useCallback(async () => {
    setRefreshing(true);
    setErrorMessage(null);
    try {
      const feed = await fetchCameraFeed();
      const nextCameras = Array.isArray(feed.cameras) ? feed.cameras : [];
      setUpstreamOk(Boolean(feed.upstreamOk));
      setLiveStates((prev) => pruneStaleLiveStates(prev, prevCamerasRef.current, nextCameras));
      prevCamerasRef.current = nextCameras;
      setCameras(nextCameras);
      if (!feed.upstreamOk && feed.message) {
        setErrorMessage(feed.message);
      }
    } catch (err) {
      setUpstreamOk(false);
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Tidak dapat terhubung ke server CCTV saat ini.",
      );
    } finally {
      setRefreshing(false);
    }
  }, [fetchCameraFeed]);

  useEffect(() => {
    let active = true;
    const savedAutoLive = readAutoLivePref();

    fetchCameraFeed()
      .then((feed) => {
        if (!active) return;
        const nextCameras = Array.isArray(feed.cameras) ? feed.cameras : [];
        setAutoLive(savedAutoLive);
        setUpstreamOk(Boolean(feed.upstreamOk));
        prevCamerasRef.current = nextCameras;
        setCameras(nextCameras);
        if (!feed.upstreamOk && feed.message) {
          setErrorMessage(feed.message);
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setAutoLive(savedAutoLive);
        setUpstreamOk(false);
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Tidak dapat terhubung ke server CCTV saat ini.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchCameraFeed]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        if (window.sessionStorage.getItem(CCTV_TRIAL_NOTICE_KEY) !== "1") {
          setShowTrialModal(true);
        }
      } catch {
        setShowTrialModal(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleCloseTrialModal = useCallback(() => {
    setShowTrialModal(false);
    try {
      window.sessionStorage.setItem(CCTV_TRIAL_NOTICE_KEY, "1");
    } catch {
      // Ignore storage errors in private browsing mode.
    }
  }, []);

  const areas = useMemo(() => {
    const set = new Set<string>();
    for (const cam of cameras) {
      if (cam.area) set.add(cam.area);
    }
    return Array.from(set);
  }, [cameras]);

  const handleCameraConnectionChange = useCallback(
    (cameraId: string, state: CctvConnectionState) => {
      setLiveStates((prev) => (prev[cameraId] === state ? prev : { ...prev, [cameraId]: state }));
    },
    [],
  );

  const handleEnterFullscreen = useCallback((cameraId: string) => {
    setFullscreenCameraId(cameraId);
    if (typeof document !== "undefined") {
      const rootEl = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
      };
      const req = rootEl.requestFullscreen ?? rootEl.webkitRequestFullscreen;
      if (typeof req === "function" && !document.fullscreenElement) {
        try {
          const result = req.call(rootEl);
          nativeFsEnteredRef.current = true;
          if (result && typeof (result as Promise<void>).catch === "function") {
            (result as Promise<void>).catch(() => {
              nativeFsEnteredRef.current = false;
            });
          }
        } catch {
          nativeFsEnteredRef.current = false;
        }
      }
      try {
        const orientation = screen.orientation as ScreenOrientation & {
          lock?: (mode: string) => Promise<void>;
        };
        if (orientation && typeof orientation.lock === "function" && window.innerWidth <= 900) {
          orientation.lock("landscape").catch(() => {});
        }
      } catch {
        // Orientation lock is optional on mobile browsers.
      }
    }
  }, []);

  const handleExitFullscreen = useCallback(() => {
    const closingId = fullscreenCameraIdRef.current;
    setFullscreenCameraId(null);
    resetCardStateAfterFullscreen(closingId);
    nativeFsEnteredRef.current = false;
    if (typeof document !== "undefined" && document.fullscreenElement) {
      const doc = document as Document & { webkitExitFullscreen?: () => Promise<void> | void };
      try {
        const exitFn = doc.exitFullscreen ?? doc.webkitExitFullscreen;
        if (typeof exitFn === "function") {
          const result = exitFn.call(doc);
          if (result && typeof (result as Promise<void>).catch === "function") {
            (result as Promise<void>).catch(() => {});
          }
        }
      } catch {
        // Ignore exit errors.
      }
    }
    try {
      screen.orientation?.unlock?.();
    } catch {
      // Ignore unlock errors.
    }
  }, [resetCardStateAfterFullscreen]);

  const handleToggleNativeFullscreen = useCallback(() => {
    if (typeof document === "undefined") return;
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    } else {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    function onFsChange() {
      const active = Boolean(document.fullscreenElement);
      setIsNativeFullscreen(active);
      if (!active && nativeFsEnteredRef.current) {
        const closingId = fullscreenCameraIdRef.current;
        nativeFsEnteredRef.current = false;
        setFullscreenCameraId(null);
        resetCardStateAfterFullscreen(closingId);
      }
    }
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, [resetCardStateAfterFullscreen]);

  const areaSummary = useMemo(
    () => summarizeAreaCameras(cameras, liveStates, selectedArea),
    [cameras, liveStates, selectedArea],
  );

  const filteredCameras = useMemo(
    () => filterVisibleCameras(cameras, liveStates, selectedArea, onlyAvailable),
    [cameras, liveStates, selectedArea, onlyAvailable],
  );

  const fullscreenCamera = useMemo(
    () => cameras.find((cam) => cam.id === fullscreenCameraId) ?? null,
    [cameras, fullscreenCameraId],
  );
  const fullscreenIndex = useMemo(
    () => filteredCameras.findIndex((cam) => cam.id === fullscreenCameraId),
    [filteredCameras, fullscreenCameraId],
  );

  useEffect(() => {
    if (!showTrialModal || fullscreenCamera) return;
    function onTrialKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        handleCloseTrialModal();
      }
    }
    window.addEventListener("keydown", onTrialKeyDown);
    return () => window.removeEventListener("keydown", onTrialKeyDown);
  }, [fullscreenCamera, handleCloseTrialModal, showTrialModal]);

  useEffect(() => {
    if (!fullscreenCamera) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        handleExitFullscreen();
      } else if (event.key === "ArrowLeft" && filteredCameras.length > 1 && fullscreenIndex >= 0) {
        const prevIdx =
          (fullscreenIndex - 1 + filteredCameras.length) % filteredCameras.length;
        setFullscreenCameraId(filteredCameras[prevIdx]?.id ?? null);
      } else if (event.key === "ArrowRight" && filteredCameras.length > 1 && fullscreenIndex >= 0) {
        const nextIdx = (fullscreenIndex + 1) % filteredCameras.length;
        setFullscreenCameraId(filteredCameras[nextIdx]?.id ?? null);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [filteredCameras, fullscreenCamera, fullscreenIndex, handleExitFullscreen]);

  function handleToggleAutoLive() {
    setAutoLive((prev) => {
      const next = !prev;
      writeAutoLivePref(next);
      return next;
    });
  }

  return (
    <section className="portal-module-shell" aria-labelledby="portal-cctv-title">
      <header className="portal-module-head">
        <div className="portal-module-head-copy">
          <p className="eyebrow portal-eyebrow">
            <Cctv size={14} aria-hidden="true" />
            <span>Pantauan Kamera RT.05</span>
          </p>
          <div className="cctv-title-row">
            <h1 id="portal-cctv-title">{settings.cctvLabel || "CCTV RT.05"}</h1>
            <span className="portal-badge is-experimental">Percobaan</span>
          </div>
          <p className="portal-module-subtitle">
            {settings.cctvNote ||
              "Tonton siaran kamera lingkungan langsung dari Portal RT.05. Ketuk Putar Live di kamera yang ingin dilihat."}
          </p>
          {!loading && (
            !upstreamOk && cameras.length === 0 ? (
              <p className="portal-module-meta">Status belum bisa diperiksa</p>
            ) : cameras.length > 0 ? (
              <p className="portal-module-meta">
                {areaSummary.availableCount} dari {areaSummary.totalCount} tersedia ·{" "}
                {areaSummary.playingCount} sedang ditonton
              </p>
            ) : null
          )}
        </div>

        <div className="portal-module-head-actions">
          <button
            type="button"
            className="button button--secondary portal-action-btn"
            onClick={() => setShowTrialModal(true)}
          >
            <Info size={15} aria-hidden="true" />
            <span>Info Percobaan</span>
          </button>

          <button
            type="button"
            className="button button--secondary portal-action-btn"
            onClick={handleManualRefresh}
            disabled={refreshing}
          >
            <RefreshCw
              size={15}
              className={refreshing ? "spinner" : undefined}
              aria-hidden="true"
            />
            <span>{refreshing ? "Memuat..." : "Segarkan"}</span>
          </button>

          <Link
            href="/app/lapor"
            className="button button--primary portal-action-btn"
          >
            <MessageSquareWarning size={16} aria-hidden="true" />
            <span>Laporan Warga</span>
          </Link>

          {adminCctvUrl && (
            <a
              href={adminCctvUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="button button--secondary portal-action-btn"
            >
              <Shield size={16} aria-hidden="true" />
              <span>Admin CCTV</span>
              <ExternalLink size={14} aria-hidden="true" />
            </a>
          )}

          {isChairman && (
            <Link
              href="/app/portal-admin?tab=cctv"
              className="button button--secondary portal-action-btn"
            >
              <Settings size={16} aria-hidden="true" />
              <span>Atur</span>
            </Link>
          )}
        </div>
      </header>

      {/* Filter & Auto-live controls */}
      {!loading && cameras.length > 0 && (
        <div className="cctv-native-controls-bar">
          <div className="portal-filter-bar" role="group" aria-label="Filter area kamera">
            <button
              type="button"
              className={`portal-filter-pill${selectedArea === "all" ? " is-active" : ""}`}
              aria-pressed={selectedArea === "all"}
              onClick={() => setSelectedArea("all")}
            >
              Semua <span className="portal-pill-count">{cameras.length}</span>
            </button>
            {areas.map((area) => (
              <button
                key={area}
                type="button"
                className={`portal-filter-pill${selectedArea === area ? " is-active" : ""}`}
                aria-pressed={selectedArea === area}
                onClick={() => setSelectedArea(area)}
              >
                {area}
              </button>
            ))}
          </div>

          <div className="cctv-native-toggles">
            <label className="cctv-native-switch">
              <input
                type="checkbox"
                checked={onlyAvailable}
                onChange={(event) => setOnlyAvailable(event.target.checked)}
              />
              <span>Hanya yang tersedia</span>
            </label>
            <label className="cctv-native-switch">
              <input
                type="checkbox"
                checked={autoLive}
                onChange={handleToggleAutoLive}
              />
              <span>Putar otomatis</span>
            </label>
          </div>
        </div>
      )}

      {errorMessage && (
        <div className="portal-admin-banner is-error" role="alert">
          <div className="portal-admin-banner-copy">
            <AlertTriangle size={18} aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            className="button button--secondary portal-inline-btn"
            onClick={handleManualRefresh}
          >
            Coba lagi
          </button>
        </div>
      )}

      {/* Main Camera Grid */}
      {loading ? (
        <div className="cctv-native-loading-box" role="status" aria-live="polite">
          <LoaderCircle size={24} className="spinner" aria-hidden="true" />
          <span>Mengambil daftar kamera RT.05...</span>
        </div>
      ) : filteredCameras.length > 0 ? (
        <div className="cctv-native-grid">
          {filteredCameras.map((camera) => {
            const playerState = liveStates[camera.id];
            const badgeInfo = resolveCameraUiStatus(camera, playerState);
            const canExpand = Boolean(camera.subStreamUrl || camera.streamUrl) && camera.status !== "offline";

            return (
              <article key={camera.id} className="cctv-native-card">
                <CctvLivePlayer
                  camera={camera}
                  preferredQuality="sub"
                  autoStart={autoLive}
                  paused={fullscreenCameraId === camera.id}
                  onExpand={() => handleEnterFullscreen(camera.id)}
                  onConnectionChange={(state) =>
                    handleCameraConnectionChange(camera.id, state)
                  }
                  showSnapshotButton
                />
                <div className="cctv-native-card-body">
                  <div className="cctv-native-card-head">
                    <div>
                      <h2>{camera.name}</h2>
                      <p className="cctv-native-card-loc">
                        <MapPin size={13} aria-hidden="true" />
                        <span>
                          {camera.location} · {camera.area}
                        </span>
                      </p>
                    </div>
                    <span className={`portal-badge ${badgeInfo.className}`}>
                      {badgeInfo.label}
                    </span>
                  </div>

                  {canExpand && (
                    <div className="cctv-native-card-footer">
                      <button
                        type="button"
                        className="button button--secondary portal-inline-btn"
                        onClick={() => handleEnterFullscreen(camera.id)}
                      >
                        <Maximize2 size={15} aria-hidden="true" />
                        <span>Layar penuh</span>
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="portal-empty-state">
          <div className="portal-empty-icon" aria-hidden="true">
            <Cctv size={28} />
          </div>
          <h2>
            {cameras.length > 0
              ? "Tidak ada kamera di filter ini"
              : !upstreamOk
                ? "Status kamera belum bisa diperiksa"
                : "Belum ada kamera yang terhubung"}
          </h2>
          <p>
            {cameras.length > 0
              ? "Coba matikan filter Hanya yang tersedia atau pilih area Semua."
              : !upstreamOk
                ? "Koneksi ke server CCTV sedang terganggu. Tekan Segarkan untuk mencoba lagi."
                : "Pastikan server CCTV aktif atau cek pengaturannya lewat tombol Admin CCTV."}
          </p>
          {cameras.length > 0 && (
            <button
              type="button"
              className="button button--secondary portal-action-btn"
              onClick={() => {
                setSelectedArea("all");
                setOnlyAvailable(false);
              }}
            >
              Tampilkan semua kamera
            </button>
          )}
        </div>
      )}

      {/* True Fullscreen Native Viewer */}
      {fullscreenCamera &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="cctv-fullscreen-backdrop"
            role="presentation"
          >
            <section
              className="cctv-fullscreen-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="cctv-fullscreen-title"
            >
              <header className="cctv-fullscreen-head">
                <div className="cctv-fullscreen-title-wrap">
                  <h2 id="cctv-fullscreen-title">{fullscreenCamera.name}</h2>
                  <p>
                    {fullscreenCamera.location} · {fullscreenCamera.area}
                  </p>
                </div>
                <div className="cctv-fullscreen-actions">
                  {filteredCameras.length > 1 && fullscreenIndex >= 0 && (
                    <>
                      <button
                        type="button"
                        className="cctv-fs-icon-btn"
                        aria-label="Kamera sebelumnya"
                        onClick={() => {
                          const prevIdx =
                            (fullscreenIndex - 1 + filteredCameras.length) %
                            filteredCameras.length;
                          setFullscreenCameraId(filteredCameras[prevIdx]?.id ?? null);
                        }}
                      >
                        <ChevronLeft size={18} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="cctv-fs-icon-btn"
                        aria-label="Kamera berikutnya"
                        onClick={() => {
                          const nextIdx = (fullscreenIndex + 1) % filteredCameras.length;
                          setFullscreenCameraId(filteredCameras[nextIdx]?.id ?? null);
                        }}
                      >
                        <ChevronRight size={18} aria-hidden="true" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className="cctv-fs-icon-btn"
                    aria-label={isNativeFullscreen ? "Perkecil dari layar penuh OS" : "Penuhi seluruh layar"}
                    title={isNativeFullscreen ? "Keluar layar penuh OS" : "Penuhi seluruh layar"}
                    onClick={handleToggleNativeFullscreen}
                  >
                    {isNativeFullscreen ? (
                      <Minimize2 size={17} aria-hidden="true" />
                    ) : (
                      <Maximize2 size={17} aria-hidden="true" />
                    )}
                  </button>
                  <button
                    type="button"
                    className="cctv-fs-icon-btn cctv-fs-close-btn"
                    aria-label="Tutup layar penuh"
                    onClick={handleExitFullscreen}
                  >
                    <X size={18} aria-hidden="true" />
                    <span>Tutup</span>
                  </button>
                </div>
              </header>

              <div className="cctv-fullscreen-stage">
                <CctvLivePlayer
                  key={fullscreenCamera.id}
                  camera={fullscreenCamera}
                  preferredQuality="main"
                  allowQualityToggle
                  autoStart
                  onConnectionChange={(state) => {
                    if (state === "error" || state === "offline" || state === "rtsp-unsupported") {
                      handleCameraConnectionChange(fullscreenCamera.id, state);
                    }
                  }}
                  showSnapshotButton
                />
              </div>
            </section>
          </div>,
          document.body,
        )}

      {/* Trial Info Popup */}
      {showTrialModal &&
        !fullscreenCamera &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="portal-login-modal-backdrop"
            role="presentation"
            onClick={(event) => {
              if (event.target === event.currentTarget) handleCloseTrialModal();
            }}
          >
            <section
              className="portal-login-modal cctv-trial-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="cctv-trial-modal-title"
            >
              <header className="portal-login-modal-head">
                <div>
                  <span className="portal-badge is-experimental">Percobaan</span>
                  <h2 id="cctv-trial-modal-title">Fitur CCTV Masih Percobaan</h2>
                </div>
                <button
                  type="button"
                  className="button button--secondary cctv-trial-close-btn"
                  aria-label="Tutup informasi percobaan CCTV"
                  onClick={handleCloseTrialModal}
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </header>
              <div className="portal-login-modal-body cctv-trial-modal-body">
                <p>
                  Pantauan CCTV RT.05 saat ini <strong>masih bersifat percobaan</strong>. Sistem
                  dijalankan menggunakan <strong>koneksi tunnel gratis</strong> dan{" "}
                  <strong>perangkat CCTV murah</strong> untuk uji coba warga.
                </p>
                <ul className="cctv-trial-modal-list">
                  <li>Kemungkinan ada jeda (delay) sekitar 15–20 detik setelah menekan Putar Live sebelum gambar bisa tampil.</li>
                  <li>Siaran sewaktu-waktu bisa melambat atau berhenti sementara.</li>
                  <li>Alamat siaran dapat terputus saat listrik padam atau perangkat restart.</li>
                  <li>Kualitas gambar dan keandalan belum sekelas sistem CCTV permanen.</li>
                </ul>
                <div className="cctv-trial-modal-foot">
                  <button
                    type="button"
                    className="button button--primary cctv-trial-confirm-btn"
                    onClick={handleCloseTrialModal}
                  >
                    Mengerti, lanjutkan
                  </button>
                </div>
              </div>
            </section>
          </div>,
          document.body,
        )}
    </section>
  );
}
