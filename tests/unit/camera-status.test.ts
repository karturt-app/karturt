import { describe, expect, it } from "vitest";
import {
  filterVisibleCameras,
  pruneStaleLiveStates,
  resolveCameraUiStatus,
  summarizeAreaCameras,
  type CctvPlayerState,
} from "@/lib/cctv/camera-status";
import type { LiveCctvCamera } from "@/lib/cctv/types";

function makeCamera(overrides: Partial<LiveCctvCamera> = {}): LiveCctvCamera {
  return {
    id: "cam-01",
    name: "Taman 2",
    location: "Gazebo",
    status: "online",
    resolution: "1280x720",
    subResolution: "640x360",
    uptime: 99,
    lastEvent: "Normal",
    lastEventMinutesAgo: 0,
    streamUrl: null,
    subStreamUrl: "https://example.invalid/cam1_sd/index.m3u8",
    snapshotUrl: null,
    streamType: "hls",
    area: "Utara",
    hasAudio: false,
    ...overrides,
  };
}

describe("resolveCameraUiStatus", () => {
  it("covers every status contract row consistently", () => {
    expect(resolveCameraUiStatus(makeCamera({ streamUrl: null, subStreamUrl: null }))).toEqual({
      label: "Belum tersedia",
      className: "",
      available: false,
      isPlaying: false,
    });

    expect(resolveCameraUiStatus(makeCamera({ status: "offline" }), "live")).toEqual({
      label: "Offline",
      className: "",
      available: false,
      isPlaying: false,
    });

    expect(
      resolveCameraUiStatus(
        makeCamera({
          streamType: "rtsp",
          subStreamUrl: "rtsp://camera.invalid/onvif2",
          streamUrl: null,
        }),
      ),
    ).toEqual({
      label: "Format tidak didukung",
      className: "is-error",
      available: false,
      isPlaying: false,
    });

    expect(resolveCameraUiStatus(makeCamera(), "rtsp-unsupported")).toEqual({
      label: "Format tidak didukung",
      className: "is-error",
      available: false,
      isPlaying: false,
    });

    expect(resolveCameraUiStatus(makeCamera(), "error")).toEqual({
      label: "Terputus",
      className: "is-error",
      available: false,
      isPlaying: false,
    });

    expect(resolveCameraUiStatus(makeCamera(), "reconnecting")).toEqual({
      label: "Tersendat",
      className: "is-maintenance",
      available: false,
      isPlaying: false,
    });

    expect(resolveCameraUiStatus(makeCamera(), "offline")).toEqual({
      label: "Offline",
      className: "",
      available: false,
      isPlaying: false,
    });

    expect(resolveCameraUiStatus(makeCamera({ status: "warning" }), "idle")).toEqual({
      label: "Gangguan",
      className: "is-maintenance",
      available: false,
      isPlaying: false,
    });

    expect(resolveCameraUiStatus(makeCamera({ status: "warning" }), "live")).toEqual({
      label: "Live",
      className: "is-online",
      available: true,
      isPlaying: true,
    });

    expect(resolveCameraUiStatus(makeCamera(), "connecting")).toEqual({
      label: "Menyambung...",
      className: "is-maintenance",
      available: true,
      isPlaying: false,
    });

    expect(resolveCameraUiStatus(makeCamera(), "idle")).toEqual({
      label: "Siap diputar",
      className: "is-online",
      available: true,
      isPlaying: false,
    });

    expect(resolveCameraUiStatus(makeCamera())).toEqual({
      label: "Siap diputar",
      className: "is-online",
      available: true,
      isPlaying: false,
    });
  });
});

describe("summarizeAreaCameras & filterVisibleCameras", () => {
  it("computes counts per selected area using the same availability rules as the filter", () => {
    const cams = [
      makeCamera({ id: "c1", area: "Utara", status: "online" }),
      makeCamera({ id: "c2", area: "Utara", status: "online" }),
      makeCamera({ id: "c3", area: "Utara", status: "warning" }),
      makeCamera({ id: "c4", area: "Selatan", status: "online" }),
    ];
    const states: Record<string, CctvPlayerState> = {
      c1: "live",
      c2: "error",
      c3: "idle",
      c4: "live",
    };

    expect(summarizeAreaCameras(cams, states, "all")).toEqual({
      totalCount: 4,
      availableCount: 2,
      playingCount: 2,
    });
    expect(summarizeAreaCameras(cams, states, "Utara")).toEqual({
      totalCount: 3,
      availableCount: 1,
      playingCount: 1,
    });

    expect(filterVisibleCameras(cams, states, "Utara", true).map((c) => c.id)).toEqual(["c1"]);
    expect(filterVisibleCameras(cams, states, "Utara", false).map((c) => c.id)).toEqual([
      "c1",
      "c2",
      "c3",
    ]);
  });
});

describe("pruneStaleLiveStates", () => {
  it("drops stale states when a camera disappears, changes URL, changes offline status, or had a terminal error", () => {
    const prev = [
      makeCamera({ id: "keep", subStreamUrl: "https://a.invalid/1/index.m3u8" }),
      makeCamera({ id: "url-changed", subStreamUrl: "https://a.invalid/old/index.m3u8" }),
      makeCamera({ id: "errored", subStreamUrl: "https://a.invalid/err/index.m3u8" }),
      makeCamera({ id: "went-offline", status: "online" }),
      makeCamera({ id: "removed" }),
    ];
    const next = [
      makeCamera({ id: "keep", subStreamUrl: "https://a.invalid/1/index.m3u8" }),
      makeCamera({ id: "url-changed", subStreamUrl: "https://b.invalid/new/index.m3u8" }),
      makeCamera({ id: "errored", subStreamUrl: "https://a.invalid/err/index.m3u8" }),
      makeCamera({ id: "went-offline", status: "offline" }),
    ];
    const states: Record<string, CctvPlayerState> = {
      keep: "live",
      "url-changed": "live",
      errored: "error",
      "went-offline": "live",
      removed: "live",
    };

    expect(pruneStaleLiveStates(states, prev, next)).toEqual({
      keep: "live",
    });
  });
});
