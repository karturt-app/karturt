import { getDb } from "@/db/client";
import { getCurrentPrincipal } from "@/lib/auth/principal";
import {
  deletePortalLink,
  updatePortalLink,
} from "@/lib/portal/service";
import {
  checkSameOriginPortalMutation,
  parsePortalJsonBody,
  portalErrorResponse,
  portalJson,
} from "../../helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const originError = checkSameOriginPortalMutation(request);
    if (originError) return originError;

    const principal = await getCurrentPrincipal();
    const parsedBody = await parsePortalJsonBody(request);
    if (!parsedBody.ok) return parsedBody.response;

    const { id } = await context.params;
    const link = await updatePortalLink(getDb(), principal, id, parsedBody.data);
    return portalJson({
      link,
      message: "Tautan layanan berhasil diperbarui.",
    });
  } catch (error) {
    return portalErrorResponse(error, "Tautan layanan belum dapat diperbarui. Silakan coba lagi.");
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const originError = checkSameOriginPortalMutation(request);
    if (originError) return originError;

    const principal = await getCurrentPrincipal();
    const { id } = await context.params;
    await deletePortalLink(getDb(), principal, id);
    return portalJson({
      ok: true,
      id,
      message: "Tautan layanan berhasil dihapus.",
    });
  } catch (error) {
    return portalErrorResponse(error, "Tautan layanan belum dapat dihapus. Silakan coba lagi.");
  }
}
