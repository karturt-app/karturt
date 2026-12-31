import { NextResponse } from "next/server";
import { isSameOriginMutation } from "@/app/api/chairman/waivers/response";
import { getDb } from "@/db/client";
import {
  getCurrentPrincipal,
  MfaEnrollmentRequiredError,
  UnauthenticatedError,
} from "@/lib/auth/principal";
import { getPublicAppUrl } from "@/lib/env";
import {
  countAccountPushSubscriptions,
  getWebPushConfig,
  PushValidationError,
  removePushSubscription,
  savePushSubscription,
} from "@/lib/push/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonNoStore(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "cache-control": "no-store" },
  });
}

export async function GET() {
  let principal;
  try {
    principal = await getCurrentPrincipal();
  } catch (error) {
    if (error instanceof UnauthenticatedError || error instanceof MfaEnrollmentRequiredError) {
      return jsonNoStore({ message: "Silakan masuk terlebih dahulu." }, 401);
    }
    return jsonNoStore({ message: "Sesi belum dapat diperiksa." }, 500);
  }

  const config = getWebPushConfig();
  let deviceCount = 0;
  try {
    deviceCount = await countAccountPushSubscriptions(getDb(), principal);
  } catch {
    deviceCount = 0;
  }

  return jsonNoStore({
    configured: config.configured,
    publicKey: config.publicKey,
    deviceCount,
  });
}

export async function POST(request: Request) {
  if (!isSameOriginMutation(request, getPublicAppUrl())) {
    return jsonNoStore({ message: "Permintaan tidak dapat diproses dari alamat ini." }, 403);
  }

  let principal;
  try {
    principal = await getCurrentPrincipal();
  } catch (error) {
    if (error instanceof UnauthenticatedError || error instanceof MfaEnrollmentRequiredError) {
      return jsonNoStore({ message: "Sesi berakhir. Silakan masuk kembali." }, 401);
    }
    return jsonNoStore({ message: "Sesi belum dapat diperiksa." }, 500);
  }

  const config = getWebPushConfig();
  if (!config.configured) {
    return jsonNoStore(
      { message: "Layanan notifikasi HP belum diaktifkan oleh pengelola server." },
      503,
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonNoStore({ message: "Data notifikasi tidak valid." }, 400);
  }

  try {
    const deviceCount = await savePushSubscription(
      getDb(),
      principal,
      rawBody,
      request.headers.get("user-agent"),
    );
    return jsonNoStore({
      ok: true,
      deviceCount,
      message: "Notifikasi HP berhasil diaktifkan untuk perangkat ini.",
    });
  } catch (error) {
    if (error instanceof PushValidationError) {
      return jsonNoStore({ message: error.message }, 400);
    }
    return jsonNoStore({ message: "Notifikasi belum dapat diaktifkan. Coba lagi sebentar." }, 500);
  }
}

export async function DELETE(request: Request) {
  if (!isSameOriginMutation(request, getPublicAppUrl())) {
    return jsonNoStore({ message: "Permintaan tidak dapat diproses dari alamat ini." }, 403);
  }

  let principal;
  try {
    principal = await getCurrentPrincipal();
  } catch (error) {
    if (error instanceof UnauthenticatedError || error instanceof MfaEnrollmentRequiredError) {
      return jsonNoStore({ message: "Sesi berakhir. Silakan masuk kembali." }, 401);
    }
    return jsonNoStore({ message: "Sesi belum dapat diperiksa." }, 500);
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonNoStore({ message: "Data notifikasi tidak valid." }, 400);
  }

  try {
    const deviceCount = await removePushSubscription(getDb(), principal, rawBody);
    return jsonNoStore({
      ok: true,
      deviceCount,
      message: "Notifikasi di perangkat ini telah dimatikan.",
    });
  } catch (error) {
    if (error instanceof PushValidationError) {
      return jsonNoStore({ message: error.message }, 400);
    }
    return jsonNoStore({ message: "Notifikasi belum dapat dimatikan. Coba lagi sebentar." }, 500);
  }
}
