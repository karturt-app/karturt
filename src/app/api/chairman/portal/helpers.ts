import { NextResponse } from "next/server";
import { isSameOriginMutation } from "@/app/api/chairman/waivers/response";
import { MfaEnrollmentRequiredError, UnauthenticatedError } from "@/lib/auth/principal";
import { getPublicAppUrl } from "@/lib/env";
import {
  PortalForbiddenError,
  PortalNotFoundError,
  PortalValidationError,
} from "@/lib/portal/service";

export function portalJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "cache-control": "no-store" },
  });
}

export function checkSameOriginPortalMutation(request: Request): NextResponse | null {
  if (!isSameOriginMutation(request, getPublicAppUrl())) {
    return portalJson({ message: "Permintaan tidak dapat diproses dari alamat ini." }, 403);
  }
  return null;
}

export async function parsePortalJsonBody(
  request: Request,
): Promise<{ ok: true; data: unknown } | { ok: false; response: NextResponse }> {
  const contentType = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (contentType !== "application/json") {
    return {
      ok: false,
      response: portalJson({ message: "Format permintaan tidak valid." }, 415),
    };
  }
  try {
    const data = await request.json();
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      response: portalJson({ message: "Data permintaan belum dapat dibaca." }, 400),
    };
  }
}

export function portalErrorResponse(error: unknown, fallback: string) {
  if (error instanceof UnauthenticatedError || error instanceof MfaEnrollmentRequiredError) {
    return portalJson({ message: "Sesi berakhir. Silakan masuk kembali." }, 401);
  }
  if (error instanceof PortalForbiddenError) {
    return portalJson({ message: error.message }, 403);
  }
  if (error instanceof PortalNotFoundError) {
    return portalJson({ message: error.message }, 404);
  }
  if (error instanceof PortalValidationError) {
    return portalJson({ message: error.message }, 400);
  }
  return portalJson({ message: fallback }, 500);
}
