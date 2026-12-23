import { getDb } from "@/db/client";
import { listPublicUmkmShops } from "@/lib/umkm/service";
import { umkmErrorResponse, umkmJson } from "./helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const shops = await listPublicUmkmShops(getDb());
    return umkmJson({ shops });
  } catch (error) {
    return umkmErrorResponse(error, "Daftar lapak UMKM warga belum dapat dimuat. Silakan coba lagi.");
  }
}
