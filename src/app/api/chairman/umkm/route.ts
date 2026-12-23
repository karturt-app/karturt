import { getDb } from "@/db/client";
import { getCurrentPrincipal } from "@/lib/auth/principal";
import { listChairmanUmkmShops } from "@/lib/umkm/service";
import { umkmErrorResponse, umkmJson } from "@/app/api/umkm/helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const principal = await getCurrentPrincipal();
    const shops = await listChairmanUmkmShops(getDb(), principal);
    return umkmJson({ shops });
  } catch (error) {
    return umkmErrorResponse(error, "Daftar lapak UMKM belum dapat dimuat. Silakan coba lagi.");
  }
}
