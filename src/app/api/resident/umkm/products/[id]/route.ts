import { getDb } from "@/db/client";
import { getCurrentPrincipal } from "@/lib/auth/principal";
import {
  deleteResidentUmkmProduct,
  updateResidentUmkmProduct,
} from "@/lib/umkm/service";
import {
  checkSameOriginUmkmMutation,
  parseUmkmJsonBody,
  umkmErrorResponse,
  umkmJson,
} from "@/app/api/umkm/helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const originError = checkSameOriginUmkmMutation(request);
    if (originError) return originError;

    const principal = await getCurrentPrincipal();
    const parsedBody = await parseUmkmJsonBody(request);
    if (!parsedBody.ok) return parsedBody.response;

    const { id } = await context.params;
    const product = await updateResidentUmkmProduct(getDb(), principal, id, parsedBody.data);
    return umkmJson({
      product,
      message: "Produk berhasil diperbarui.",
    });
  } catch (error) {
    return umkmErrorResponse(error, "Produk belum dapat diperbarui. Silakan coba lagi.");
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const originError = checkSameOriginUmkmMutation(request);
    if (originError) return originError;

    const principal = await getCurrentPrincipal();
    const { id } = await context.params;
    await deleteResidentUmkmProduct(getDb(), principal, id);
    return umkmJson({
      ok: true,
      id,
      message: "Produk berhasil dihapus.",
    });
  } catch (error) {
    return umkmErrorResponse(error, "Produk belum dapat dihapus. Silakan coba lagi.");
  }
}
