import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import {
  getCurrentPrincipal,
  MfaEnrollmentRequiredError,
  UnauthenticatedError,
} from "@/lib/auth/principal";
import { getAuthenticatedPortalSnapshot } from "@/lib/portal/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "cache-control": "no-store" };

export async function GET() {
  try {
    const principal = await getCurrentPrincipal();
    const hub = await getAuthenticatedPortalSnapshot(getDb(), principal);
    return NextResponse.json({ hub }, { status: 200, headers: NO_STORE_HEADERS });
  } catch (error) {
    if (error instanceof UnauthenticatedError || error instanceof MfaEnrollmentRequiredError) {
      return NextResponse.json(
        { message: "Sesi berakhir. Silakan masuk kembali." },
        { status: 401, headers: NO_STORE_HEADERS },
      );
    }
    return NextResponse.json(
      { message: "Hub Portal RT belum dapat dimuat. Silakan coba lagi." },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
