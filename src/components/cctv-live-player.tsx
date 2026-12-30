"use client";

import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Cctv,
  LoaderCircle,
  Maximize2,
  Play,
  RefreshCw,
  Volume2,
  VolumeX,
  WifiOff,
} from "lucide-react";
import type { LiveCctvCamera } from "@/lib/cctv/types";
import {
  captureCameraSnapshot,
  formatWibClock,
  readCachedThumb,
  sanitizeMediaMtxPlaylist,
  stripHlsQueryParams,
  writeCachedThumb,
} from "@/lib/cctv/hls-utils";
import type { CctvPlayerState } from "@/lib/cctv/camera-status";

export type CctvConnectionState = CctvPlayerState;

interface CctvLivePlayerProps {
  camera: LiveCctvCamera;
  preferredQuality?: "sub" | "main";
  allowQualityToggle?: boolean;
  autoStart?: boolean;
  paused?: boolean;
  onExpand?: () => void;
  onConnectionChange?: (state: CctvConnectionState) => void;
  showSnapshotButton?: boolean;
}

export function CctvLivePlayer({
  camera,
  preferredQuality = "sub",
  allowQualityToggle = false,
  autoStart = false,
  paused = false,
  onExpand,
  onConnectionChange,
  showSnapshotButton = false,
}: CctvLivePlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<{
    destroy: () => void;
    stopLoad: () => void;
    startLoad: (pos?: number) => void;
    loadSource: (url: string) => void;
    recoverMediaError: () => void;
  } | null>(null);
  const retryCountRef = useRef(0);
  const retryTimerRef = useRef<number | null>(null);
  const waitingTimerRef = useRef<number | null>(null);

  const hasMain = Boolean(camera.streamUrl);
  const hasSub = Boolean(camera.subStreamUrl);
  const hasBoth = hasMain && hasSub;

  const [quality, setQuality] = useState<"sub" | "main">(() => {
    if (preferredQuality === "main") return hasMain ? "main" : "sub";
    return hasSub ? "sub" : "main";
  });
  const [isStarted, setIsStarted] = useState<boolean>(autoStart);
  const [muted, setMuted] = useState<boolean>(true);
  const [reloadNonce, setReloadNonce] = useState<number>(0);
  const [connState, setConnState] = useState<CctvConnectionState>("idle");
  const [cachedThumb, setCachedThumb] = useState<string | null>(null);
  const [wibClock, setWibClock] = useState<string>("");
  const [snapshotFeedback, setSnapshotFeedback] = useState<string | null>(null);
  const onConnectionChangeRef = useRef(onConnectionChange);

  useEffect(() => {
    onConnectionChangeRef.current = onConnectionChange;
  }, [onConnectionChange]);

  useEffect(() => {
    onConnectionChangeRef.current?.(connState);
  }, [connState]);

  const activeUrl =
    quality === "main"
      ? camera.streamUrl ?? camera.subStreamUrl
      : camera.subStreamUrl ?? camera.streamUrl;

  const isUnavailable = camera.status === "offline" || !activeUrl;

  useEffect(() => {
    setCachedThumb(readCachedThumb(camera.id));
  }, [camera.id]);

  useEffect(() => {
    if (autoStart) setIsStarted(true);
  }, [autoStart]);

  useEffect(() => {
    setWibClock(formatWibClock(new Date()));
    const interval = window.setInterval(() => {
      setWibClock(formatWibClock(new Date()));
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (video) {
      video.muted = muted;
    }
  }, [muted]);

  useEffect(() => {
    if (isUnavailable) {
      setConnState("offline");
      return;
    }
    if (activeUrl.toLowerCase().startsWith("rtsp://")) {
      setConnState("rtsp-unsupported");
      return;
    }
    if (!isStarted) {
      setConnState("idle");
      return;
    }

    let disposed = false;
    retryCountRef.current = 0;
    setConnState("connecting");

    const clearTimers = () => {
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      if (waitingTimerRef.current !== null) {
        window.clearTimeout(waitingTimerRef.current);
        waitingTimerRef.current = null;
      }
    };

    const video = videoRef.current;
    if (!video) return;

    const attemptPlay = () => {
      if (disposed || paused || document.visibilityState === "hidden") return;
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {
          if (disposed) return;
          video.muted = true;
          setMuted(true);
          video.play().catch(() => {});
        });
      }
    };

    let lastCurrentTime = video.currentTime;

    const onPlaying = () => {
      if (disposed || paused || document.visibilityState === "hidden") return;
      clearTimers();
      retryCountRef.current = 0;
      lastCurrentTime = video.currentTime;
      setConnState("live");

      window.setTimeout(() => {
        if (disposed || !video || video.videoWidth <= 0) return;
        try {
          const thumbCanvas = document.createElement("canvas");
          thumbCanvas.width = 320;
          thumbCanvas.height = 180;
          const ctx = thumbCanvas.getContext("2d");
          if (!ctx) return;
          ctx.drawImage(video, 0, 0, 320, 180);
          const dataUrl = thumbCanvas.toDataURL("image/jpeg", 0.65);
          if (dataUrl.startsWith("data:image/jpeg;base64,")) {
            writeCachedThumb(camera.id, dataUrl);
            setCachedThumb(dataUrl);
          }
        } catch {
          // Ignore CORS taint on thumbnail cache.
        }
      }, 800);
    };

    const onTimeUpdate = () => {
      if (disposed || paused || document.visibilityState === "hidden" || video.paused) return;
      if (video.currentTime > lastCurrentTime) {
        lastCurrentTime = video.currentTime;
        if (waitingTimerRef.current !== null) {
          window.clearTimeout(waitingTimerRef.current);
          waitingTimerRef.current = null;
        }
        setConnState((prev) => (prev === "live" ? prev : "live"));
      }
    };

    const onWaiting = () => {
      if (disposed || paused || document.visibilityState === "hidden") return;
      if (waitingTimerRef.current !== null) return;
      waitingTimerRef.current = window.setTimeout(() => {
        waitingTimerRef.current = null;
        if (!disposed) {
          setConnState((prev) => (prev === "live" ? "reconnecting" : prev));
        }
      }, 8000);
    };

    const onPause = () => {
      if (disposed) return;
      if (paused || document.visibilityState === "hidden") {
        if (waitingTimerRef.current !== null) {
          window.clearTimeout(waitingTimerRef.current);
          waitingTimerRef.current = null;
        }
        setConnState((prev) =>
          prev === "live" || prev === "connecting" || prev === "reconnecting"
            ? "idle"
            : prev,
        );
      }
    };

    const onNativeError = () => {
      if (disposed) return;
      setConnState("error");
    };

    video.addEventListener("playing", onPlaying);
    video.addEventListener("timeupdate", onTimeUpdate);
    video.addEventListener("waiting", onWaiting);
    video.addEventListener("stalled", onWaiting);
    video.addEventListener("pause", onPause);

    async function setupPlayback() {
      if (!video || !activeUrl || disposed) return;
      try {
        const hlsModule = await import("hls.js");
        if (disposed) return;
        const Hls = hlsModule.default;

        if (Hls.isSupported()) {
          const BaseLoader = Hls.DefaultConfig.loader;

          class NoLlHlsPlaylistLoader extends BaseLoader {
            load(
              context: Parameters<InstanceType<typeof BaseLoader>["load"]>[0],
              config: Parameters<InstanceType<typeof BaseLoader>["load"]>[1],
              callbacks: Parameters<InstanceType<typeof BaseLoader>["load"]>[2],
            ) {
              const sanitizedContext = {
                ...context,
                url: stripHlsQueryParams(context.url),
              };
              const wrappedCallbacks = {
                ...callbacks,
                onSuccess(
                  response: Parameters<typeof callbacks.onSuccess>[0],
                  stats: Parameters<typeof callbacks.onSuccess>[1],
                  ctx: Parameters<typeof callbacks.onSuccess>[2],
                  networkDetails: Parameters<typeof callbacks.onSuccess>[3],
                ) {
                  if (typeof response.data === "string") {
                    response.data = sanitizeMediaMtxPlaylist(response.data);
                  }
                  callbacks.onSuccess(response, stats, ctx, networkDetails);
                },
              };
              super.load(sanitizedContext, config, wrappedCallbacks);
            }
          }

          const instance = new Hls({
            enableWorker: true,
            lowLatencyMode: false,
            backBufferLength: 30,
            maxBufferLength: 36,
            maxMaxBufferLength: 72,
            liveSyncDurationCount: 3,
            liveMaxLatencyDurationCount: 12,
            manifestLoadingMaxRetry: 6,
            fragLoadingMaxRetry: 6,
            levelLoadingMaxRetry: 6,
            manifestLoadingRetryDelay: 1000,
            fragLoadingRetryDelay: 1000,
            manifestLoadingTimeOut: 15000,
            fragLoadingTimeOut: 20000,
            pLoader: NoLlHlsPlaylistLoader as unknown as typeof Hls.DefaultConfig.pLoader,
            xhrSetup(xhr, url) {
              const cleaned = stripHlsQueryParams(url);
              if (cleaned !== url) xhr.open("GET", cleaned, true);
            },
          });

          hlsRef.current = instance;
          instance.attachMedia(video);

          instance.on(Hls.Events.MEDIA_ATTACHED, () => {
            if (!disposed) {
              instance.loadSource(stripHlsQueryParams(activeUrl));
            }
          });

          instance.on(Hls.Events.MANIFEST_PARSED, () => {
            attemptPlay();
          });

          instance.on(Hls.Events.ERROR, (_event, data) => {
            if (disposed || !data.fatal) return;
            if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
              instance.recoverMediaError();
              return;
            }
            if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
              retryCountRef.current += 1;
              if (retryCountRef.current <= 10) {
                setConnState("reconnecting");
                const delay = Math.min(15000, 1000 * 2 ** (retryCountRef.current - 1));
                const is404 = data.response?.code === 404;
                retryTimerRef.current = window.setTimeout(() => {
                  if (disposed) return;
                  if (is404) {
                    instance.loadSource(stripHlsQueryParams(activeUrl));
                  } else {
                    instance.startLoad();
                  }
                }, delay);
                return;
              }
            }
            setConnState("error");
          });

          return;
        }

        // Safari / iOS native HLS fallback
        video.addEventListener("error", onNativeError);
        video.src = stripHlsQueryParams(activeUrl);
        attemptPlay();
      } catch {
        if (!disposed) setConnState("error");
      }
    }

    setupPlayback();

    return () => {
      disposed = true;
      clearTimers();
      video.removeEventListener("playing", onPlaying);
      video.removeEventListener("timeupdate", onTimeUpdate);
      video.removeEventListener("waiting", onWaiting);
      video.removeEventListener("stalled", onWaiting);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("error", onNativeError);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }, [activeUrl, camera.id, isStarted, isUnavailable, paused, reloadNonce]);

  // Pause/resume gracefully when hidden or modal pauses background grid
  useEffect(() => {
    const syncVisibility = () => {
      const video = videoRef.current;
      const hls = hlsRef.current;
      if (!video || !isStarted || isUnavailable) return;

      const shouldPause = paused || document.visibilityState === "hidden";
      if (shouldPause) {
        if (waitingTimerRef.current !== null) {
          window.clearTimeout(waitingTimerRef.current);
          waitingTimerRef.current = null;
        }
        hls?.stopLoad();
        video.pause();
        setConnState((prev) =>
          prev === "live" || prev === "connecting" || prev === "reconnecting"
            ? "idle"
            : prev,
        );
      } else {
        hls?.startLoad(-1);
        video.play().catch(() => {});
      }
    };

    syncVisibility();
    document.addEventListener("visibilitychange", syncVisibility);
    return () => document.removeEventListener("visibilitychange", syncVisibility);
  }, [isStarted, isUnavailable, paused]);

  function handleSnapshot() {
    const qualityText =
      quality === "main"
        ? `HD (${camera.resolution})`
        : `SD (${camera.subResolution})`;
    const ok = captureCameraSnapshot(videoRef.current, camera, qualityText);
    setSnapshotFeedback(ok ? "Foto tersimpan" : "Gagal simpan");
    window.setTimeout(() => setSnapshotFeedback(null), 2200);
  }

  const coverImage = camera.snapshotUrl || cachedThumb;

  return (
    <div className="cctv-native-stage">
      <video
        ref={videoRef}
        className={`cctv-native-video${connState === "live" ? " is-live" : ""}`}
        playsInline
        autoPlay={!paused}
        muted={muted}
        crossOrigin="anonymous"
      />

      {/* Top HUD */}
      <div className="cctv-native-hud-top">
        <span
          className={`cctv-native-live-chip${
            connState === "live"
              ? " is-live"
              : connState === "offline" || connState === "error"
                ? " is-offline"
                : ""
          }`}
        >
          <span className="cctv-native-dot" aria-hidden="true" />
          <span>
            {connState === "live"
              ? "LIVE"
              : connState === "connecting"
                ? "Menyambung..."
                : connState === "reconnecting"
                  ? "Menyambung ulang..."
                  : connState === "offline"
                    ? "Offline"
                    : connState === "error"
                      ? "Terputus"
                      : "Siap diputar"}
          </span>
        </span>

        {wibClock && (
          <span className="cctv-native-clock" aria-hidden="true">
            {wibClock} WIB
          </span>
        )}
      </div>

      {/* Idle cover (Start-on-demand saves citizen mobile data) */}
      {connState === "idle" && !isUnavailable && (
        <div className="cctv-native-overlay">
          {coverImage && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={coverImage}
              alt={`Pratinjau ${camera.name}`}
              className="cctv-native-cover"
              loading="lazy"
            />
          )}
          <div className="cctv-native-overlay-scrim" />
          <button
            type="button"
            className="button button--primary cctv-native-play-btn"
            onClick={() => setIsStarted(true)}
          >
            <Play size={16} aria-hidden="true" />
            <span>Putar Live</span>
          </button>
        </div>
      )}

      {/* Connecting / Reconnecting */}
      {(connState === "connecting" || connState === "reconnecting") && (
        <div className="cctv-native-overlay cctv-native-overlay--status" role="status" aria-live="polite">
          <LoaderCircle size={24} className="spinner" aria-hidden="true" />
          <span>
            {connState === "connecting"
              ? "Menghubungkan kamera..."
              : "Jaringan tersendat, menyambung ulang..."}
          </span>
        </div>
      )}

      {/* Offline / Unconfigured */}
      {connState === "offline" && (
        <div className="cctv-native-overlay cctv-native-overlay--muted">
          <WifiOff size={24} aria-hidden="true" />
          <strong>Kamera sedang offline</strong>
          <span>Belum ada siaran aktif di titik ini.</span>
        </div>
      )}

      {/* RTSP unsupported notice */}
      {connState === "rtsp-unsupported" && (
        <div className="cctv-native-overlay cctv-native-overlay--muted">
          <Cctv size={24} aria-hidden="true" />
          <strong>Format RTSP belum didukung browser</strong>
          <span>Gunakan alamat HLS (.m3u8) dari MediaMTX.</span>
        </div>
      )}

      {/* Fatal error */}
      {connState === "error" && (
        <div className="cctv-native-overlay cctv-native-overlay--muted">
          <WifiOff size={24} aria-hidden="true" />
          <strong>Siaran terputus</strong>
          <button
            type="button"
            className="button button--secondary cctv-native-retry-btn"
            onClick={() => {
              retryCountRef.current = 0;
              setReloadNonce((n) => n + 1);
            }}
          >
            <RefreshCw size={15} aria-hidden="true" />
            <span>Sambung ulang</span>
          </button>
        </div>
      )}

      {/* Bottom Controls */}
      {!isUnavailable && (
        <div className="cctv-native-hud-bottom">
          <div className="cctv-native-hud-left">
            {allowQualityToggle && hasBoth ? (
              <div className="cctv-quality-group" role="group" aria-label="Pilih kualitas video">
                <button
                  type="button"
                  className={`cctv-hud-pill${quality === "main" ? " is-active" : ""}`}
                  onClick={() => setQuality("main")}
                >
                  HD
                </button>
                <button
                  type="button"
                  className={`cctv-hud-pill${quality === "sub" ? " is-active" : ""}`}
                  onClick={() => setQuality("sub")}
                >
                  Hemat
                </button>
              </div>
            ) : (
              <span className="cctv-hud-res">
                {quality === "main" ? camera.resolution : camera.subResolution}
              </span>
            )}
          </div>

          <div className="cctv-native-hud-right">
            {camera.hasAudio && isStarted && (
              <button
                type="button"
                className="cctv-hud-icon-btn"
                onClick={() => setMuted((prev) => !prev)}
                aria-label={muted ? "Nyalakan suara" : "Matikan suara"}
                title={muted ? "Nyalakan suara" : "Matikan suara"}
              >
                {muted ? <VolumeX size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}
              </button>
            )}
            {showSnapshotButton && isStarted && (
              <button
                type="button"
                className="cctv-hud-icon-btn"
                onClick={handleSnapshot}
                aria-label="Simpan foto tangkapan layar"
                title={snapshotFeedback ?? "Simpan foto (PNG)"}
              >
                <Camera size={16} aria-hidden="true" />
              </button>
            )}
            {onExpand && (
              <button
                type="button"
                className="cctv-hud-icon-btn"
                onClick={onExpand}
                aria-label={`Perbesar ${camera.name}`}
                title="Perbesar layar penuh"
              >
                <Maximize2 size={16} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      )}

      {snapshotFeedback && (
        <div className="cctv-snapshot-toast" role="status">
          {snapshotFeedback}
        </div>
      )}
    </div>
  );
}
