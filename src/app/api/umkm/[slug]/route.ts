import { getDb } from "@/db/client";
import { getPublicUmkmShopBySlug } from "@/lib/umkm/service";
import { umkmErrorResponse, umkmJson } from "../helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await context.params;
    const shop = await getPublicUmkmShopBySlug(getDb(), slug);
    if (!shop) {
      return umkmJson({ message: "Lapak UMKM tidak ditemukan." }, 404);
    }
    return umkmJson({ shop });
  } catch (error) {
    return umkmErrorResponse(error, "Detail lapak UMKM belum dapat dimuat. Silakan coba lagi.");
  }
}
