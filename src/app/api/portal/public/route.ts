import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { getPublicPortalSnapshot } from "@/lib/portal/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "cache-control": "no-store" };

export async function GET() {
  try {
    const portal = await getPublicPortalSnapshot(getDb());
    return NextResponse.json({ portal }, { status: 200, headers: NO_STORE_HEADERS });
  } catch {
    return NextResponse.json(
      { message: "Informasi Portal RT belum dapat dimuat. Silakan coba lagi." },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
