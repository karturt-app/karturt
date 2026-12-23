import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/client";
import {
  getCurrentPrincipal,
  MfaEnrollmentRequiredError,
  UnauthenticatedError,
} from "@/lib/auth/principal";
import {
  ChairmanBillingYearConflictError,
  ChairmanBillingYearForbiddenError,
  ChairmanBillingYearIdempotencyConflictError,
  InvalidChairmanBillingYearInputError,
  openBillingYear,
  previewNextBillingYear,
} from "@/lib/billing/chairman-billing-years";
import { getPublicAppUrl } from "@/lib/env";
import { isSameOriginMutation } from "@/app/api/chairman/waivers/response";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const uuidV4Schema = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);

const openYearBodySchema = z
  .object({
    year: z.number().int().min(2000).max(2200),
    baseMonthlyAmount: z.number().int().positive().max(2_147_483_647),
    preserveHouseholdTariffs: z.boolean().default(true),
  })
  .strict();

function json(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "cache-control": "no-store" },
  });
}

function errorResponse(error: unknown) {
  if (error instanceof UnauthenticatedError || error instanceof MfaEnrollmentRequiredError) {
    return json({ message: "Sesi berakhir. Silakan masuk kembali." }, 401);
  }
  if (error instanceof ChairmanBillingYearForbiddenError) {
    return json({ message: error.message }, 403);
  }
  if (error instanceof InvalidChairmanBillingYearInputError) {
    return json({ message: error.message }, 400);
  }
  if (
    error instanceof ChairmanBillingYearIdempotencyConflictError ||
    error instanceof ChairmanBillingYearConflictError
  ) {
    return json({ message: error.message }, 409);
  }
  return json({ message: "Permintaan tahun tagihan belum dapat diproses. Silakan coba lagi." }, 500);
}

export async function GET() {
  try {
    const principal = await getCurrentPrincipal();
    const preview = await previewNextBillingYear(getDb(), principal);
    return json(preview);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    if (!isSameOriginMutation(request, getPublicAppUrl())) {
      return json({ message: "Permintaan tidak dapat diproses dari alamat ini." }, 403);
    }
    const principal = await getCurrentPrincipal();
    if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
      return json({ message: "Format permintaan tidak valid." }, 415);
    }
    const idempotencyKey = uuidV4Schema.safeParse(request.headers.get("idempotency-key"));
    if (!idempotencyKey.success) {
      return json({ message: "Permintaan belum dapat diproses. Silakan coba lagi." }, 400);
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return json({ message: "Data pembukaan tahun tagihan belum dapat dibaca." }, 400);
    }
    const parsed = openYearBodySchema.safeParse(body);
    if (!parsed.success) {
      return json({ message: "Periksa kembali tahun tagihan dan nominal tarif dasar." }, 400);
    }

    const result = await openBillingYear(getDb(), principal, {
      ...parsed.data,
      idempotencyKey: idempotencyKey.data,
    });

    return json(
      {
        ...result,
        message: result.idempotentReplay
          ? `Tahun tagihan ${result.year} sudah dibuka sebelumnya.`
          : `Tahun tagihan ${result.year} berhasil dibuka untuk ${result.generatedHouseholdCount} rumah aktif.`,
      },
      result.idempotentReplay ? 200 : 201,
    );
  } catch (error) {
    return errorResponse(error);
  }
}
