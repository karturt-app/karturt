import { getDb } from "@/db/client";
import { getCurrentPrincipal } from "@/lib/auth/principal";
import { moderateUmkmShop } from "@/lib/umkm/service";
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
    const shop = await moderateUmkmShop(getDb(), principal, id, parsedBody.data);
    return umkmJson({
      shop,
      message: shop.isHiddenByChairman
        ? "Lapak UMKM berhasil disembunyikan dari etalase publik."
        : "Lapak UMKM berhasil ditampilkan kembali di etalase publik.",
    });
  } catch (error) {
    return umkmErrorResponse(error, "Status moderasi lapak belum dapat diperbarui. Silakan coba lagi.");
  }
}
