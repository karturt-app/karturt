import { getDb } from "@/db/client";
import { getCurrentPrincipal } from "@/lib/auth/principal";
import { updatePortalSettings } from "@/lib/portal/service";
import {
  checkSameOriginPortalMutation,
  parsePortalJsonBody,
  portalErrorResponse,
  portalJson,
} from "../helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PUT(request: Request) {
  try {
    const originError = checkSameOriginPortalMutation(request);
    if (originError) return originError;

    const principal = await getCurrentPrincipal();
    const parsedBody = await parsePortalJsonBody(request);
    if (!parsedBody.ok) return parsedBody.response;

    const settings = await updatePortalSettings(getDb(), principal, parsedBody.data);
    return portalJson({
      settings,
      message: "Pengaturan Portal RT berhasil disimpan.",
    });
  } catch (error) {
    return portalErrorResponse(error, "Pengaturan Portal RT belum dapat disimpan. Silakan coba lagi.");
  }
}
