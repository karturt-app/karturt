import type { LiveCctvCamera } from "@/lib/cctv/types";

const THUMB_STORAGE_KEY = "portal-rt05:cctv-thumb-cache";
const AUTOLIVE_STORAGE_KEY = "portal-rt05:cctv-auto-live";

export function stripHlsQueryParams(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    let changed = false;
    for (const key of ["_HLS_msn", "_HLS_part", "_HLS_skip"]) {
      if (parsed.searchParams.has(key)) {
        parsed.searchParams.delete(key);
        changed = true;
      }
    }
    return changed ? parsed.toString() : rawUrl;
  } catch {
    return rawUrl;
  }
}

export function sanitizeMediaMtxPlaylist(rawText: string): string {
  const lines = rawText.split(/\r?\n/);
  const cleaned: string[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    const trimmed = line.trim();

    if (
      trimmed.startsWith("#EXT-X-SERVER-CONTROL") ||
      trimmed.startsWith("#EXT-X-PART-INF") ||
      trimmed.startsWith("#EXT-X-PART:") ||
      trimmed.startsWith("#EXT-X-PRELOAD-HINT")
    ) {
      continue;
    }

    if (trimmed === "#EXT-X-GAP") {
      // Strip segment-scoped tags right before #EXT-X-GAP, keeping the segment URI intact.
      while (cleaned.length > 0) {
        const prev = cleaned[cleaned.length - 1]?.trim() ?? "";
        if (
          prev.startsWith("#EXTINF:") ||
          prev.startsWith("#EXT-X-BYTERANGE:") ||
          prev.startsWith("#EXT-X-BITRATE:") ||
          prev.startsWith("#EXT-X-PROGRAM-DATE-TIME:")
        ) {
          cleaned.pop();
        } else {
          break;
        }
      }
      continue;
    }

    cleaned.push(line);
  }

  return cleaned.join("\n");
}

export function readCachedThumb(cameraId: string): string | null {
  try {
    const raw = localStorage.getItem(THUMB_STORAGE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, string>;
    const val = map[cameraId];
    return typeof val === "string" && val.startsWith("data:image/") ? val : null;
  } catch {
    return null;
  }
}

export function writeCachedThumb(cameraId: string, dataUrl: string): void {
  try {
    const raw = localStorage.getItem(THUMB_STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[cameraId] = dataUrl;
    const keys = Object.keys(map);
    if (keys.length > 16) {
      delete map[keys[0]!];
    }
    localStorage.setItem(THUMB_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota or private-window failures.
  }
}

export function readAutoLivePref(): boolean {
  try {
    return localStorage.getItem(AUTOLIVE_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function writeAutoLivePref(enabled: boolean): void {
  try {
    localStorage.setItem(AUTOLIVE_STORAGE_KEY, enabled ? "true" : "false");
  } catch {
    // Ignore storage failures.
  }
}

export function formatWibClock(date: Date): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
      timeZone: "Asia/Jakarta",
    }).format(date);
  } catch {
    return date.toTimeString().slice(0, 8);
  }
}

export function captureCameraSnapshot(
  video: HTMLVideoElement | null,
  camera: LiveCctvCamera,
  qualityLabel: string,
): boolean {
  try {
    const width = video && video.videoWidth > 0 ? video.videoWidth : 1280;
    const height = video && video.videoHeight > 0 ? video.videoHeight : 720;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return false;

    let drewVideo = false;
    if (video && video.videoWidth > 0 && video.readyState >= 2) {
      try {
        ctx.drawImage(video, 0, 0, width, height);
        ctx.getImageData(0, 0, 1, 1);
        drewVideo = true;
      } catch {
        drewVideo = false;
      }
    }

    if (!drewVideo) {
      ctx.fillStyle = "#102029";
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#d9ede8";
      ctx.font = "700 28px sans-serif";
      ctx.fillText(`PORTAL RT.05 · ${camera.name}`, 48, height / 2 - 12);
      ctx.fillStyle = "#88a9a6";
      ctx.font = "500 18px sans-serif";
      ctx.fillText(
        `${camera.location} · Pratinjau video tidak dapat disalin langsung karena CORS stream`,
        48,
        height / 2 + 24,
      );
    }

    const barHeight = Math.max(44, Math.round(height * 0.08));
    ctx.fillStyle = "rgba(11, 24, 31, 0.82)";
    ctx.fillRect(0, height - barHeight, width, barHeight);
    ctx.fillStyle = "#f2fbf8";
    ctx.font = `700 ${Math.max(14, Math.round(barHeight * 0.36))}px sans-serif`;

    const now = new Date();
    const stamp = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).format(now);

    ctx.fillText(
      `PORTAL RT.05 | ${camera.name} · ${camera.location}`,
      18,
      height - Math.round(barHeight * 0.34),
    );
    const rightText = `${qualityLabel} · ${stamp} WIB`;
    const metrics = ctx.measureText(rightText);
    ctx.fillText(
      rightText,
      Math.max(18, width - metrics.width - 18),
      height - Math.round(barHeight * 0.34),
    );

    const dataUrl = canvas.toDataURL("image/png");
    const anchor = document.createElement("a");
    anchor.href = dataUrl;
    anchor.download = `cctv-${camera.id}-${Date.now()}.png`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    return true;
  } catch {
    return false;
  }
}
