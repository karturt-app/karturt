import { getDb } from "@/db/client";
import { getCurrentPrincipal } from "@/lib/auth/principal";
import { getResidentUmkmShop, upsertResidentUmkmShop } from "@/lib/umkm/service";
import {
  checkSameOriginUmkmMutation,
  parseUmkmJsonBody,
  umkmErrorResponse,
  umkmJson,
} from "@/app/api/umkm/helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const principal = await getCurrentPrincipal();
    const { shop, houseLabel } = await getResidentUmkmShop(getDb(), principal);
    return umkmJson({ shop, houseLabel });
  } catch (error) {
    return umkmErrorResponse(error, "Data lapak UMKM kamu belum dapat dimuat. Silakan coba lagi.");
  }
}

export async function PUT(request: Request) {
  try {
    const originError = checkSameOriginUmkmMutation(request);
    if (originError) return originError;

    const principal = await getCurrentPrincipal();
    const parsedBody = await parseUmkmJsonBody(request);
    if (!parsedBody.ok) return parsedBody.response;

    const shop = await upsertResidentUmkmShop(getDb(), principal, parsedBody.data);
    return umkmJson({
      shop,
      message: "Profil lapak UMKM berhasil disimpan.",
    });
  } catch (error) {
    return umkmErrorResponse(error, "Profil lapak UMKM belum dapat disimpan. Silakan coba lagi.");
  }
}
