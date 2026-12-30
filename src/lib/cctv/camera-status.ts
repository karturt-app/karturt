import type { LiveCctvCamera } from "@/lib/cctv/types";

export type CctvPlayerState =
  | "idle"
  | "connecting"
  | "live"
  | "reconnecting"
  | "error"
  | "offline"
  | "rtsp-unsupported";

export interface CameraUiStatus {
  label: string;
  className: "" | "is-online" | "is-maintenance" | "is-error";
  available: boolean;
  isPlaying: boolean;
}

export interface CameraAreaSummary {
  totalCount: number;
  availableCount: number;
  playingCount: number;
}

function getCameraPrimaryUrl(camera: LiveCctvCamera): string | null {
  return camera.subStreamUrl ?? camera.streamUrl ?? null;
}

function hasOnlyRtspUrl(camera: LiveCctvCamera): boolean {
  const candidates = [camera.subStreamUrl, camera.streamUrl].filter(
    (value): value is string => typeof value === "string" && value.trim().length > 0,
  );
  if (candidates.length === 0) return false;
  return candidates.every((url) => url.trim().toLowerCase().startsWith("rtsp://"));
}

export function resolveCameraUiStatus(
  camera: LiveCctvCamera,
  playerState?: CctvPlayerState,
): CameraUiStatus {
  const primaryUrl = getCameraPrimaryUrl(camera);
  if (!primaryUrl) {
    return {
      label: "Belum tersedia",
      className: "",
      available: false,
      isPlaying: false,
    };
  }

  if (camera.status === "offline") {
    return {
      label: "Offline",
      className: "",
      available: false,
      isPlaying: false,
    };
  }

  if (
    playerState === "rtsp-unsupported" ||
    (camera.streamType === "rtsp" && hasOnlyRtspUrl(camera)) ||
    hasOnlyRtspUrl(camera)
  ) {
    return {
      label: "Format tidak didukung",
      className: "is-error",
      available: false,
      isPlaying: false,
    };
  }

  // Verified live playback takes precedence over source warning flags.
  if (playerState === "live") {
    return {
      label: "Live",
      className: "is-online",
      available: true,
      isPlaying: true,
    };
  }

  if (playerState === "error") {
    return {
      label: "Terputus",
      className: "is-error",
      available: false,
      isPlaying: false,
    };
  }

  if (playerState === "reconnecting") {
    return {
      label: "Tersendat",
      className: "is-maintenance",
      available: false,
      isPlaying: false,
    };
  }

  if (playerState === "offline") {
    return {
      label: "Offline",
      className: "",
      available: false,
      isPlaying: false,
    };
  }

  if (camera.status === "warning") {
    return {
      label: "Gangguan",
      className: "is-maintenance",
      available: false,
      isPlaying: false,
    };
  }

  if (playerState === "connecting") {
    return {
      label: "Menyambung...",
      className: "is-maintenance",
      available: true,
      isPlaying: false,
    };
  }

  return {
    label: "Siap diputar",
    className: "is-online",
    available: true,
    isPlaying: false,
  };
}

export function summarizeAreaCameras(
  cameras: readonly LiveCctvCamera[],
  liveStates: Readonly<Record<string, CctvPlayerState | undefined>>,
  selectedArea: string,
): CameraAreaSummary {
  const areaCameras =
    selectedArea === "all"
      ? cameras
      : cameras.filter((cam) => cam.area === selectedArea);

  let availableCount = 0;
  const playingIds = new Set<string>();

  for (const camera of areaCameras) {
    const uiStatus = resolveCameraUiStatus(camera, liveStates[camera.id]);
    if (uiStatus.available) availableCount += 1;
    if (uiStatus.isPlaying) playingIds.add(camera.id);
  }

  return {
    totalCount: areaCameras.length,
    availableCount,
    playingCount: playingIds.size,
  };
}

export function filterVisibleCameras(
  cameras: readonly LiveCctvCamera[],
  liveStates: Readonly<Record<string, CctvPlayerState | undefined>>,
  selectedArea: string,
  onlyAvailable: boolean,
): LiveCctvCamera[] {
  return cameras.filter((camera) => {
    if (selectedArea !== "all" && camera.area !== selectedArea) return false;
    if (onlyAvailable && !resolveCameraUiStatus(camera, liveStates[camera.id]).available) {
      return false;
    }
    return true;
  });
}

export function pruneStaleLiveStates(
  prevStates: Readonly<Record<string, CctvPlayerState>>,
  prevCameras: readonly LiveCctvCamera[],
  nextCameras: readonly LiveCctvCamera[],
): Record<string, CctvPlayerState> {
  const prevById = new Map(prevCameras.map((camera) => [camera.id, camera]));
  const nextStates: Record<string, CctvPlayerState> = {};

  for (const nextCamera of nextCameras) {
    const prevState = prevStates[nextCamera.id];
    if (!prevState) continue;

    const prevCamera = prevById.get(nextCamera.id);
    if (!prevCamera) continue;

    const urlChanged =
      prevCamera.streamUrl !== nextCamera.streamUrl ||
      prevCamera.subStreamUrl !== nextCamera.subStreamUrl;
    const statusChangedToOffline =
      prevCamera.status !== "offline" && nextCamera.status === "offline";
    const statusRecoveredFromOffline =
      prevCamera.status === "offline" && nextCamera.status !== "offline";

    if (urlChanged || statusChangedToOffline || statusRecoveredFromOffline) {
      continue;
    }

    // Clear terminal error/offline states on manual refresh so retry stays clean.
    if (prevState === "error" || prevState === "offline") {
      continue;
    }

    nextStates[nextCamera.id] = prevState;
  }

  return nextStates;
}
