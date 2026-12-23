import { getDb } from "@/db/client";
import { getCurrentPrincipal } from "@/lib/auth/principal";
import { createPortalAnnouncement } from "@/lib/portal/service";
import {
  checkSameOriginPortalMutation,
  parsePortalJsonBody,
  portalErrorResponse,
  portalJson,
} from "../helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const originError = checkSameOriginPortalMutation(request);
    if (originError) return originError;

    const principal = await getCurrentPrincipal();
    const parsedBody = await parsePortalJsonBody(request);
    if (!parsedBody.ok) return parsedBody.response;

    const announcement = await createPortalAnnouncement(getDb(), principal, parsedBody.data);
    return portalJson(
      {
        announcement,
        message: "Pengumuman berhasil diterbitkan.",
      },
      201,
    );
  } catch (error) {
    return portalErrorResponse(error, "Pengumuman belum dapat disimpan. Silakan coba lagi.");
  }
}
