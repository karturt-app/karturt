import { NextResponse } from "next/server";
import { z } from "zod";
import { POST as typedLoginPost } from "@/app/api/login/[type]/route";
import { getDb } from "@/db/client";
import { findUniqueLoginAccount } from "@/lib/auth/login-account";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const unifiedPayloadSchema = z
  .object({
    identifier: z.string().trim().min(1).max(100),
    pin: z.string().regex(/^\d{6}$/),
    website: z.string().max(200).optional(),
  })
  .strict();

const GENERIC_AUTH_ERROR = "Nomor rumah, username, atau PIN belum cocok.";

function buildForwardedRequest(request: Request, targetPath: string, body: Record<string, unknown>) {
  const forwardedHeaders = new Headers({ "content-type": "application/json" });
  for (const name of ["origin", "cookie", "x-forwarded-for", "x-real-ip", "user-agent", "accept-language"]) {
    const value = request.headers.get(name);
    if (value) forwardedHeaders.set(name, value);
  }
  return new Request(new URL(targetPath, request.url), {
    method: "POST",
    headers: forwardedHeaders,
    body: JSON.stringify(body),
  });
}

function normalizeFailureResponse(response: Response) {
  if (response.status === 429) {
    return NextResponse.json(
      { message: "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi." },
      { status: 429, headers: { "cache-control": "no-store" } },
    );
  }
  return NextResponse.json(
    { message: GENERIC_AUTH_ERROR },
    { status: 401, headers: { "cache-control": "no-store" } },
  );
}

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Periksa kembali nomor rumah, username, dan PIN kamu." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  const parsed = unifiedPayloadSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { message: "Isi nomor rumah atau username serta PIN 6 digit." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  if (parsed.data.website) {
    return NextResponse.json(
      { message: GENERIC_AUTH_ERROR },
      { status: 401, headers: { "cache-control": "no-store" } },
    );
  }

  const { identifier, pin } = parsed.data;
  const db = getDb();
  const [officialAccount, residentAccount] = await Promise.all([
    findUniqueLoginAccount(db, "official", identifier),
    findUniqueLoginAccount(db, "resident", identifier),
  ]);

  const tryOfficial = async () => {
    const forwarded = buildForwardedRequest(request, "/api/login/official", {
      identifier,
      pin,
      website: "",
    });
    return typedLoginPost(forwarded, { params: Promise.resolve({ type: "official" }) });
  };

  const tryResident = async () => {
    const forwarded = buildForwardedRequest(request, "/api/login/resident", {
      identifier,
      password: pin,
      website: "",
    });
    return typedLoginPost(forwarded, { params: Promise.resolve({ type: "resident" }) });
  };

  if (officialAccount && officialAccount.status === "active") {
    const officialResponse = await tryOfficial();
    if (officialResponse.ok) return officialResponse;
    if (residentAccount && residentAccount.status === "active") {
      const residentResponse = await tryResident();
      if (residentResponse.ok) return residentResponse;
      return normalizeFailureResponse(residentResponse);
    }
    return normalizeFailureResponse(officialResponse);
  }

  if (residentAccount && residentAccount.status === "active") {
    const residentResponse = await tryResident();
    if (residentResponse.ok) return residentResponse;
    return normalizeFailureResponse(residentResponse);
  }

  // Keep consistent failure timing via the standard resident path without leaking account type.
  const unmatchedResponse = await tryResident();
  return normalizeFailureResponse(unmatchedResponse);
}
