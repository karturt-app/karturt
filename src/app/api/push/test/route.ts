import { NextResponse } from "next/server";
import { isSameOriginMutation } from "@/app/api/chairman/waivers/response";
import { getDb } from "@/db/client";
import {
  getCurrentPrincipal,
  MfaEnrollmentRequiredError,
  UnauthenticatedError,
} from "@/lib/auth/principal";
import { getPublicAppUrl } from "@/lib/env";
import { getWebPushConfig, sendTestPushToAccount } from "@/lib/push/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonNoStore(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "cache-control": "no-store" },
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

  if (!getWebPushConfig().configured) {
    return jsonNoStore(
      { message: "Layanan notifikasi HP belum dikonfigurasi di server." },
      503,
    );
  }

  try {
    const result = await sendTestPushToAccount(getDb(), principal);
    if (result.attempted === 0) {
      return jsonNoStore(
        { message: "Belum ada perangkat yang terdaftar. Aktifkan notifikasi terlebih dahulu." },
        400,
      );
    }
    if (result.sent === 0) {
      return jsonNoStore(
        {
          message:
            "Pengiriman tes gagal atau izin notifikasi di perangkat sudah kedaluwarsa. Coba matikan lalu aktifkan ulang.",
        },
        502,
      );
    }
    return jsonNoStore({
      ok: true,
      sent: result.sent,
      message: "Tes notifikasi sudah dikirim ke perangkat kamu.",
    });
  } catch {
    return jsonNoStore({ message: "Tes notifikasi belum berhasil dikirim." }, 500);
  }
}
