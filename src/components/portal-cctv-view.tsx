"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  Cctv,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  LoaderCircle,
  MapPin,
  Maximize2,
  MessageSquareWarning,
  RefreshCw,
  Settings,
  Shield,
  X,
} from "lucide-react";
import { CctvLivePlayer } from "@/components/cctv-live-player";
import type { LiveCctvCamera, LiveCctvFeedResponse } from "@/lib/cctv/types";
import { readAutoLivePref, writeAutoLivePref } from "@/lib/cctv/hls-utils";
import { isSafeHttpUrl } from "@/lib/portal/format";
import type { PortalSettingsDto } from "@/lib/portal/types";

interface PortalCctvViewProps {
  settings: PortalSettingsDto;
  isChairman: boolean;
  isOfficial?: boolean;
}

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
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedArea, setSelectedArea] = useState<string>("all");
  const [onlyOnline, setOnlyOnline] = useState<boolean>(false);
  const [autoLive, setAutoLive] = useState<boolean>(false);
  const [fullscreenCameraId, setFullscreenCameraId] = useState<string | null>(null);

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

  const handleManualRefresh = useCallback(async () => {
    setRefreshing(true);
    setErrorMessage(null);
    try {
      const feed = await fetchCameraFeed();
      setCameras(Array.isArray(feed.cameras) ? feed.cameras : []);
      if (!feed.upstreamOk && feed.message) {
        setErrorMessage(feed.message);
      }
    } catch (err) {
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
        setAutoLive(savedAutoLive);
        setCameras(Array.isArray(feed.cameras) ? feed.cameras : []);
        if (!feed.upstreamOk && feed.message) {
          setErrorMessage(feed.message);
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setAutoLive(savedAutoLive);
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

  const areas = useMemo(() => {
    const set = new Set<string>();
    for (const cam of cameras) {
      if (cam.area) set.add(cam.area);
    }
    return Array.from(set);
  }, [cameras]);

  const onlineCount = useMemo(
    () => cameras.filter((cam) => cam.status === "online" && (cam.subStreamUrl || cam.streamUrl)).length,
    [cameras],
  );

  const filteredCameras = useMemo(() => {
    return cameras.filter((cam) => {
      if (selectedArea !== "all" && cam.area !== selectedArea) return false;
      if (onlyOnline && (cam.status !== "online" || (!cam.subStreamUrl && !cam.streamUrl))) {
        return false;
      }
      return true;
    });
  }, [cameras, onlyOnline, selectedArea]);

  const fullscreenIndex = useMemo(
    () => filteredCameras.findIndex((cam) => cam.id === fullscreenCameraId),
    [filteredCameras, fullscreenCameraId],
  );
  const fullscreenCamera = fullscreenIndex >= 0 ? filteredCameras[fullscreenIndex] : null;

  useEffect(() => {
    if (!fullscreenCamera) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setFullscreenCameraId(null);
      } else if (event.key === "ArrowLeft" && filteredCameras.length > 1) {
        const prevIdx =
          (fullscreenIndex - 1 + filteredCameras.length) % filteredCameras.length;
        setFullscreenCameraId(filteredCameras[prevIdx]?.id ?? null);
      } else if (event.key === "ArrowRight" && filteredCameras.length > 1) {
        const nextIdx = (fullscreenIndex + 1) % filteredCameras.length;
        setFullscreenCameraId(filteredCameras[nextIdx]?.id ?? null);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [filteredCameras, fullscreenCamera, fullscreenIndex]);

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
          <h1 id="portal-cctv-title">{settings.cctvLabel || "CCTV RT.05"}</h1>
          <p className="portal-module-subtitle">
            {settings.cctvNote ||
              "Tonton siaran kamera lingkungan langsung dari Portal RT.05. Ketuk Putar Live di kamera yang ingin dilihat."}
          </p>
          {!loading && cameras.length > 0 && (
            <p className="portal-module-meta">
              {onlineCount} dari {cameras.length} titik kamera aktif sekarang
            </p>
          )}
        </div>

        <div className="portal-module-head-actions">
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
                checked={onlyOnline}
                onChange={(event) => setOnlyOnline(event.target.checked)}
              />
              <span>Hanya yang aktif</span>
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
            const isOnline =
              camera.status === "online" && Boolean(camera.subStreamUrl || camera.streamUrl);
            return (
              <article key={camera.id} className="cctv-native-card">
                <CctvLivePlayer
                  camera={camera}
                  preferredQuality="sub"
                  autoStart={autoLive}
                  paused={fullscreenCameraId === camera.id}
                  onExpand={() => setFullscreenCameraId(camera.id)}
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
                    <span
                      className={`portal-badge ${
                        isOnline
                          ? "is-online"
                          : camera.status === "warning"
                            ? "is-maintenance"
                            : ""
                      }`}
                    >
                      {isOnline
                        ? "Online"
                        : camera.status === "warning"
                          ? "Gangguan"
                          : "Offline"}
                    </span>
                  </div>

                  {isOnline && (
                    <div className="cctv-native-card-footer">
                      <button
                        type="button"
                        className="button button--secondary portal-inline-btn"
                        onClick={() => setFullscreenCameraId(camera.id)}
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
              : "Belum ada kamera yang terhubung"}
          </h2>
          <p>
            {cameras.length > 0
              ? "Coba matikan filter Hanya yang aktif atau pilih area Semua."
              : "Pastikan server CCTV aktif atau cek pengaturannya lewat tombol Admin CCTV."}
          </p>
          {cameras.length > 0 && (
            <button
              type="button"
              className="button button--secondary portal-action-btn"
              onClick={() => {
                setSelectedArea("all");
                setOnlyOnline(false);
              }}
            >
              Tampilkan semua kamera
            </button>
          )}
        </div>
      )}

      {/* Fullscreen Native Modal Viewer */}
      {fullscreenCamera &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="cctv-fullscreen-backdrop"
            role="presentation"
            onClick={(event) => {
              if (event.target === event.currentTarget) setFullscreenCameraId(null);
            }}
          >
            <section
              className="cctv-fullscreen-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="cctv-fullscreen-title"
            >
              <header className="cctv-fullscreen-head">
                <div>
                  <h2 id="cctv-fullscreen-title">{fullscreenCamera.name}</h2>
                  <p>
                    {fullscreenCamera.location} · {fullscreenCamera.area}
                  </p>
                </div>
                <div className="cctv-fullscreen-actions">
                  {filteredCameras.length > 1 && (
                    <>
                      <button
                        type="button"
                        className="portal-modal-close"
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
                        className="portal-modal-close"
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
                    className="portal-modal-close"
                    aria-label="Tutup layar penuh"
                    onClick={() => setFullscreenCameraId(null)}
                  >
                    <X size={18} aria-hidden="true" />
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
                  showSnapshotButton
                />
              </div>
            </section>
          </div>,
          document.body,
        )}
    </section>
  );
}
