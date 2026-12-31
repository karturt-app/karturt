import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import {
  getCurrentPrincipal,
  MfaEnrollmentRequiredError,
  UnauthenticatedError,
} from "@/lib/auth/principal";
import type { LiveCameraStatus, LiveCctvCamera, LiveCctvFeedResponse } from "@/lib/cctv/types";
import {
  DEFAULT_CCTV_URL,
  getAuthenticatedPortalSnapshot,
} from "@/lib/portal/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isSafeHttpsOrHttp(raw: unknown): raw is string {
  if (typeof raw !== "string" || !raw.trim()) return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function normalizeStatus(raw: unknown): LiveCameraStatus {
  if (raw === "online" || raw === "warning" || raw === "offline") return raw;
  return "offline";
}

function normalizeCamera(raw: unknown, index: number): LiveCctvCamera | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const id =
    typeof record.id === "string" && record.id.trim()
      ? record.id.trim()
      : `cam-${index + 1}`;
  const name =
    typeof record.name === "string" && record.name.trim()
      ? record.name.trim()
      : `Kamera ${index + 1}`;
  const location =
    typeof record.location === "string" && record.location.trim()
      ? record.location.trim()
      : "Lingkungan RT.05";

  const streamUrl = isSafeHttpsOrHttp(record.streamUrl) ? record.streamUrl.trim() : null;
  const subStreamUrl = isSafeHttpsOrHttp(record.subStreamUrl) ? record.subStreamUrl.trim() : null;
  const snapshotUrl = isSafeHttpsOrHttp(record.snapshotUrl) ? record.snapshotUrl.trim() : null;
  const streamType =
    record.streamType === "hls" || record.streamType === "rtsp"
      ? record.streamType
      : streamUrl || subStreamUrl
        ? "hls"
        : null;

  return {
    id,
    name,
    location,
    status: normalizeStatus(record.status),
    resolution:
      typeof record.resolution === "string" && record.resolution.trim()
        ? record.resolution.trim()
        : "1080p",
    subResolution:
      typeof record.subResolution === "string" && record.subResolution.trim()
        ? record.subResolution.trim()
        : "360p",
    uptime: typeof record.uptime === "number" && Number.isFinite(record.uptime) ? record.uptime : 99.5,
    lastEvent:
      typeof record.lastEvent === "string" && record.lastEvent.trim()
        ? record.lastEvent.trim()
        : "Normal",
    lastEventMinutesAgo:
      typeof record.lastEventMinutesAgo === "number" && Number.isFinite(record.lastEventMinutesAgo)
        ? record.lastEventMinutesAgo
        : 0,
    streamUrl,
    subStreamUrl,
    snapshotUrl,
    streamType,
    area:
      typeof record.area === "string" && record.area.trim()
        ? record.area.trim()
        : "Lingkungan",
    hasAudio: Boolean(record.hasAudio),
    isSample: Boolean(record.isSample),
  };
}

async function probeTunnelOrigin(origin: string): Promise<boolean> {
  const probeController = new AbortController();
  const probeTimeout = setTimeout(() => probeController.abort(), 2500);
  try {
    // Lightweight root-origin HEAD check: detects dead Cloudflare Quick Tunnels
    // (DNS failure / HTTP 530/502/503/504) WITHOUT touching MediaMTX stream paths/muxers.
    const res = await fetch(`${origin}/`, {
      method: "HEAD",
      cache: "no-store",
      redirect: "manual",
      signal: probeController.signal,
      headers: { "user-agent": "Portal-RT05/2.0" },
    });
    if (res.status === 530 || res.status === 502 || res.status === 503 || res.status === 504) {
      return false;
    }
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(probeTimeout);
  }
}

async function applyLiveTunnelReachability(cameras: LiveCctvCamera[]): Promise<LiveCctvCamera[]> {
  const origins = new Set<string>();
  for (const cam of cameras) {
    if (cam.status === "offline") continue;
    const candidate = cam.subStreamUrl ?? cam.streamUrl;
    if (!candidate) continue;
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        origins.add(parsed.origin);
      }
    } catch {
      // ignore invalid URL
    }
  }

  if (origins.size === 0) return cameras;

  const results = new Map<string, boolean>();
  await Promise.all(
    Array.from(origins).map(async (origin) => {
      results.set(origin, await probeTunnelOrigin(origin));
    }),
  );

  return cameras.map((cam) => {
    if (cam.status === "offline") return cam;
    const candidate = cam.subStreamUrl ?? cam.streamUrl;
    if (!candidate) {
      return { ...cam, status: "offline" as const };
    }
    try {
      const origin = new URL(candidate).origin;
      if (results.get(origin) === false) {
        return {
          ...cam,
          status: "offline" as const,
          lastEvent: "Tunnel kamera tidak aktif",
        };
      }
    } catch {
      return { ...cam, status: "offline" as const };
    }
    return cam;
  });
}

export async function GET() {
  let principal;
  try {
    principal = await getCurrentPrincipal();
  } catch (error) {
    if (error instanceof UnauthenticatedError || error instanceof MfaEnrollmentRequiredError) {
      return NextResponse.json(
        { message: "Silakan masuk terlebih dahulu untuk mengakses CCTV RT.05." },
        { status: 401, headers: { "cache-control": "no-store" } },
      );
    }
    return NextResponse.json(
      { message: "Sesi belum dapat diperiksa." },
      { status: 500, headers: { "cache-control": "no-store" } },
    );
  }

  let baseUrl = DEFAULT_CCTV_URL;
  try {
    const portal = await getAuthenticatedPortalSnapshot(getDb(), principal);
    if (isSafeHttpsOrHttp(portal.settings.cctvUrl)) {
      baseUrl = portal.settings.cctvUrl.trim();
    }
  } catch {
    baseUrl = DEFAULT_CCTV_URL;
  }

  let endpoint: string;
  try {
    endpoint = new URL("/api/cameras", baseUrl).toString();
  } catch {
    endpoint = new URL("/api/cameras", DEFAULT_CCTV_URL).toString();
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(endpoint, {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
      headers: {
        accept: "application/json",
        "user-agent": "Portal-RT05/2.0",
      },
    });

    if (!response.ok) {
      const payload: LiveCctvFeedResponse = {
        cameras: [],
        sourceUrl: baseUrl,
        fetchedAt: new Date().toISOString(),
        upstreamOk: false,
        message: "Server kamera CCTV sedang sibuk. Coba muat ulang sebentar lagi.",
      };
      return NextResponse.json(payload, { status: 200, headers: { "cache-control": "no-store" } });
    }

    const rawJson = (await response.json().catch(() => null)) as { cameras?: unknown } | null;
    const rawList = Array.isArray(rawJson?.cameras) ? rawJson.cameras : [];
    const normalizedCameras = rawList
      .map((item, idx) => normalizeCamera(item, idx))
      .filter((item): item is LiveCctvCamera => item !== null);
    const cameras = await applyLiveTunnelReachability(normalizedCameras);

    const payload: LiveCctvFeedResponse = {
      cameras,
      sourceUrl: baseUrl,
      fetchedAt: new Date().toISOString(),
      upstreamOk: true,
    };
    return NextResponse.json(payload, { status: 200, headers: { "cache-control": "no-store" } });
  } catch {
    const payload: LiveCctvFeedResponse = {
      cameras: [],
      sourceUrl: baseUrl,
      fetchedAt: new Date().toISOString(),
      upstreamOk: false,
      message: "Tidak dapat menghubungi server kamera CCTV saat ini.",
    };
    return NextResponse.json(payload, { status: 200, headers: { "cache-control": "no-store" } });
  } finally {
    clearTimeout(timeout);
  }
}
