import { NextResponse } from "next/server";
import { z } from "zod";
import { isSameOriginMutation } from "@/app/api/chairman/waivers/response";
import { getDb } from "@/db/client";
import {
  getCurrentPrincipal,
  MfaEnrollmentRequiredError,
  UnauthenticatedError,
} from "@/lib/auth/principal";
import { getPublicAppUrl } from "@/lib/env";
import { resolveLockedReporterLabel } from "@/lib/cctv/reporter";
import {
  DEFAULT_CCTV_URL,
  getAuthenticatedPortalSnapshot,
} from "@/lib/portal/service";
import { notifyRolesPush } from "@/lib/push/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export interface CitizenReportItem {
  id: string;
  cameraId: string | null;
  cameraName: string;
  reporter: string;
  location: string;
  description: string;
  photoData: string | null;
  hasPhoto: boolean;
  status: "baru" | "diproses" | "selesai";
  createdAt: string;
}

const createReportSchema = z
  .object({
    cameraId: z.string().trim().max(80).nullable().optional(),
    cameraName: z.string().trim().max(120).optional(),
    reporter: z.string().trim().max(120).optional(),
    location: z.string().trim().min(3, "Lokasi kejadian minimal 3 karakter.").max(200),
    description: z.string().trim().min(5, "Keterangan laporan minimal 5 karakter.").max(2000),
    photoData: z
      .string()
      .trim()
      .max(450_000, "Ukuran foto terlalu besar.")
      .refine((v) => v.startsWith("data:image/"), "Format foto tidak valid.")
      .nullable()
      .optional(),
    honeypot: z.string().max(200).optional(),
  })
  .strict();

function isSafeHttpUrl(raw: unknown): raw is string {
  if (typeof raw !== "string" || !raw.trim()) return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

async function resolveCctvBaseUrl(principal: Awaited<ReturnType<typeof getCurrentPrincipal>>) {
  try {
    const portal = await getAuthenticatedPortalSnapshot(getDb(), principal);
    if (isSafeHttpUrl(portal.settings.cctvUrl)) {
      return portal.settings.cctvUrl.trim();
    }
  } catch {
    // Fallback to default CCTV portal.
  }
  return DEFAULT_CCTV_URL;
}

export async function GET(request: Request) {
  let principal;
  try {
    principal = await getCurrentPrincipal();
  } catch (error) {
    if (error instanceof UnauthenticatedError || error instanceof MfaEnrollmentRequiredError) {
      return NextResponse.json(
        { message: "Silakan masuk terlebih dahulu untuk melihat laporan warga." },
        { status: 401, headers: { "cache-control": "no-store" } },
      );
    }
    return NextResponse.json(
      { message: "Sesi belum dapat diperiksa." },
      { status: 500, headers: { "cache-control": "no-store" } },
    );
  }

  const baseUrl = await resolveCctvBaseUrl(principal);
  const reportId = new URL(request.url).searchParams.get("id")?.trim();

  const targetUrl = new URL("/api/reports", baseUrl);
  if (reportId) {
    targetUrl.searchParams.set("id", reportId);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const upstream = await fetch(targetUrl.toString(), {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
      headers: {
        accept: "application/json",
        "user-agent": "Portal-RT05/2.0",
      },
    });

    const data = (await upstream.json().catch(() => null)) as Record<string, unknown> | null;
    if (!upstream.ok) {
      return NextResponse.json(
        {
          reports: [],
          upstreamOk: false,
          message:
            (typeof data?.error === "string" && data.error) ||
            "Daftar laporan warga belum dapat dimuat saat ini.",
        },
        { status: reportId ? upstream.status : 200, headers: { "cache-control": "no-store" } },
      );
    }

    if (reportId) {
      return NextResponse.json(
        {
          id: typeof data?.id === "string" ? data.id : reportId,
          photoData: typeof data?.photoData === "string" ? data.photoData : null,
        },
        { status: 200, headers: { "cache-control": "no-store" } },
      );
    }

    return NextResponse.json(
      {
        reports: Array.isArray(data?.reports) ? data.reports : [],
        upstreamOk: true,
        sourceUrl: baseUrl,
      },
      { status: 200, headers: { "cache-control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      {
        reports: [],
        upstreamOk: false,
        message: "Server laporan warga sedang tidak dapat dihubungi.",
      },
      { status: reportId ? 502 : 200, headers: { "cache-control": "no-store" } },
    );
  } finally {
    clearTimeout(timeout);
  }
}

export async function POST(request: Request) {
  if (!isSameOriginMutation(request, getPublicAppUrl())) {
    return NextResponse.json(
      { message: "Permintaan tidak dapat diproses dari alamat ini." },
      { status: 403, headers: { "cache-control": "no-store" } },
    );
  }

  let principal;
  try {
    principal = await getCurrentPrincipal();
  } catch (error) {
    if (error instanceof UnauthenticatedError || error instanceof MfaEnrollmentRequiredError) {
      return NextResponse.json(
        { message: "Silakan masuk terlebih dahulu untuk mengirim laporan." },
        { status: 401, headers: { "cache-control": "no-store" } },
      );
    }
    return NextResponse.json(
      { message: "Sesi belum dapat diperiksa." },
      { status: 500, headers: { "cache-control": "no-store" } },
    );
  }

  const contentType = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (contentType !== "application/json") {
    return NextResponse.json(
      { message: "Format permintaan harus berupa JSON." },
      { status: 415, headers: { "cache-control": "no-store" } },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Isian laporan tidak valid." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  const parsed = createReportSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { message: parsed.error.issues[0]?.message ?? "Periksa kembali data laporan kamu." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  if (parsed.data.honeypot && parsed.data.honeypot.trim().length > 0) {
    return NextResponse.json(
      { message: "Permintaan tidak valid." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  const [baseUrl, lockedReporter] = await Promise.all([
    resolveCctvBaseUrl(principal),
    resolveLockedReporterLabel(getDb(), principal),
  ]);
  const targetUrl = new URL("/api/reports", baseUrl).toString();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const upstream = await fetch(targetUrl, {
      method: "POST",
      cache: "no-store",
      signal: controller.signal,
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        "user-agent": "Portal-RT05/2.0",
      },
      body: JSON.stringify({
        cameraId: parsed.data.cameraId ?? null,
        cameraName: parsed.data.cameraName || "Laporan Umum",
        reporter: lockedReporter,
        location: parsed.data.location,
        description: parsed.data.description,
        photoData: parsed.data.photoData ?? null,
        honeypot: "",
      }),
    });

    const data = (await upstream.json().catch(() => null)) as Record<string, unknown> | null;
    if (!upstream.ok) {
      return NextResponse.json(
        {
          message:
            (typeof data?.error === "string" && data.error) ||
            "Laporan belum berhasil dikirim. Coba lagi sebentar.",
        },
        { status: upstream.status >= 400 && upstream.status < 500 ? upstream.status : 502, headers: { "cache-control": "no-store" } },
      );
    }

    if (principal.rtUnitId) {
      await notifyRolesPush(
        getDb(),
        principal.rtUnitId,
        ["rt_chairman", "treasurer"],
        {
          title: `Laporan Warga Baru (${lockedReporter})`,
          body: `${parsed.data.location}: ${parsed.data.description}`,
          url: "/app/lapor",
          tag: "portal-rt05-lapor",
        },
      );
    }

    return NextResponse.json(
      {
        report: data?.report ?? null,
        message: "Laporan kamu sudah terkirim dan langsung masuk ke pengurus RT.",
      },
      { status: 201, headers: { "cache-control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { message: "Koneksi ke server laporan terputus. Coba kirim ulang sebentar lagi." },
      { status: 502, headers: { "cache-control": "no-store" } },
    );
  } finally {
    clearTimeout(timeout);
  }
}
