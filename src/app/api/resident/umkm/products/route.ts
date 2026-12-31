import { getDb } from "@/db/client";
import { getCurrentPrincipal } from "@/lib/auth/principal";
import { createResidentUmkmProduct } from "@/lib/umkm/service";
import {
  checkSameOriginUmkmMutation,
  parseUmkmJsonBody,
  umkmErrorResponse,
  umkmJson,
} from "@/app/api/umkm/helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const originError = checkSameOriginUmkmMutation(request);
    if (originError) return originError;

    const principal = await getCurrentPrincipal();
    const parsedBody = await parseUmkmJsonBody(request);
    if (!parsedBody.ok) return parsedBody.response;

    const product = await createResidentUmkmProduct(getDb(), principal, parsedBody.data);
    return umkmJson(
      {
        product,
        message: "Produk berhasil ditambahkan.",
      },
      201,
    );
  } catch (error) {
    return umkmErrorResponse(error, "Produk belum dapat ditambahkan. Silakan coba lagi.");
  }
}
