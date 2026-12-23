import { NextResponse } from "next/server";
import { isSameOriginMutation } from "@/app/api/chairman/waivers/response";
import { MfaEnrollmentRequiredError, UnauthenticatedError } from "@/lib/auth/principal";
import { getPublicAppUrl } from "@/lib/env";
import {
  UmkmForbiddenError,
  UmkmNotFoundError,
  UmkmValidationError,
} from "@/lib/umkm/service";

export function umkmJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "cache-control": "no-store" },
  });
}

export function checkSameOriginUmkmMutation(request: Request): NextResponse | null {
  if (!isSameOriginMutation(request, getPublicAppUrl())) {
    return umkmJson({ message: "Permintaan tidak dapat diproses dari alamat ini." }, 403);
  }
  return null;
}

export async function parseUmkmJsonBody(
  request: Request,
): Promise<{ ok: true; data: unknown } | { ok: false; response: NextResponse }> {
  const contentType = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (contentType !== "application/json") {
    return {
      ok: false,
      response: umkmJson({ message: "Format permintaan tidak valid." }, 415),
    };
  }
  try {
    const data = await request.json();
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      response: umkmJson({ message: "Data permintaan belum dapat dibaca." }, 400),
    };
  }
}

export function umkmErrorResponse(error: unknown, fallback: string) {
  if (error instanceof UnauthenticatedError || error instanceof MfaEnrollmentRequiredError) {
    return umkmJson({ message: "Sesi berakhir. Silakan masuk kembali." }, 401);
  }
  if (error instanceof UmkmForbiddenError) {
    return umkmJson({ message: error.message }, 403);
  }
  if (error instanceof UmkmNotFoundError) {
    return umkmJson({ message: error.message }, 404);
  }
  if (error instanceof UmkmValidationError) {
    return umkmJson({ message: error.message }, 400);
  }
  return umkmJson({ message: fallback }, 500);
}
