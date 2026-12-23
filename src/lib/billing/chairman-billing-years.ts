import { createHash, randomUUID } from "node:crypto";
import { and, asc, desc, eq, gte, inArray, isNull, lte, or } from "drizzle-orm";
import type { AppDatabase } from "@/db/client";
import {
  billingYears,
  feeRates,
  households,
  monthlyDueRecordingCorrections,
  monthlyDues,
  rtSettings,
} from "@/db/schema";
import { appendAuditEvent } from "@/lib/audit/writer";
import { canPerform, type Principal } from "@/lib/auth/permissions";
import { assertActiveChairman } from "@/lib/billing/chairman-fee-rates";
import { buildAnnualDues } from "@/lib/billing/generator";
import { jakartaBusinessDate } from "@/lib/officials/lifecycle";

const uuidV4Pattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_POSTGRES_INTEGER = 2_147_483_647;

export class ChairmanBillingYearForbiddenError extends Error {}
export class InvalidChairmanBillingYearInputError extends Error {}
export class ChairmanBillingYearConflictError extends Error {}
export class ChairmanBillingYearIdempotencyConflictError extends ChairmanBillingYearConflictError {}
export class ChairmanBillingYearInvariantError extends Error {}

export interface BillingYearTariffBreakdownItem {
  monthlyAmount: number;
  householdCount: number;
}

export interface NextBillingYearPreview {
  currentOpenYear: { id: string; year: number } | null;
  suggestedYear: number;
  existingDraftYear: { id: string; year: number } | null;
  activeHouseholdCount: number;
  suggestedBaseMonthlyAmount: number;
  tariffBreakdown: BillingYearTariffBreakdownItem[];
  hasPriorYear: boolean;
}

export interface OpenBillingYearInput {
  year: number;
  baseMonthlyAmount: number;
  preserveHouseholdTariffs: boolean;
  idempotencyKey: string;
}

export interface OpenBillingYearResult {
  id: string;
  year: number;
  status: "open";
  closedPriorYear: number | null;
  baseMonthlyAmount: number;
  generatedHouseholdCount: number;
  generatedDueCount: number;
  carriedTariffCount: number;
  idempotentReplay: boolean;
}

type DbLike = Pick<AppDatabase, "select" | "insert" | "update">;

function requestFingerprint(input: Omit<OpenBillingYearInput, "idempotencyKey">) {
  return createHash("sha256")
    .update(JSON.stringify({
      version: 1,
      purpose: "open-billing-year",
      year: input.year,
      baseMonthlyAmount: input.baseMonthlyAmount,
      preserveHouseholdTariffs: input.preserveHouseholdTariffs,
    }))
    .digest("hex");
}

function normalizeOpenInput(input: OpenBillingYearInput) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new InvalidChairmanBillingYearInputError("Data pembukaan tahun tagihan belum lengkap.");
  }
  const allowedKeys = new Set(["year", "baseMonthlyAmount", "preserveHouseholdTariffs", "idempotencyKey"]);
  if (Object.keys(input).some((key) => !allowedKeys.has(key))) {
    throw new InvalidChairmanBillingYearInputError("Data pembukaan tahun tagihan tidak valid.");
  }
  if (!Number.isInteger(input.year) || input.year < 2000 || input.year > 2200) {
    throw new InvalidChairmanBillingYearInputError("Tahun tagihan harus berada di antara 2000 dan 2200.");
  }
  if (
    !Number.isSafeInteger(input.baseMonthlyAmount) ||
    input.baseMonthlyAmount <= 0 ||
    input.baseMonthlyAmount > MAX_POSTGRES_INTEGER
  ) {
    throw new InvalidChairmanBillingYearInputError("Nominal tarif dasar harus berupa bilangan rupiah bulat yang valid.");
  }
  if (typeof input.preserveHouseholdTariffs !== "boolean") {
    throw new InvalidChairmanBillingYearInputError("Pilihan penerusan tarif rumah tidak valid.");
  }
  if (typeof input.idempotencyKey !== "string" || !uuidV4Pattern.test(input.idempotencyKey)) {
    throw new InvalidChairmanBillingYearInputError("Kunci permintaan pembukaan tahun tidak valid.");
  }
  return {
    year: input.year,
    baseMonthlyAmount: input.baseMonthlyAmount,
    preserveHouseholdTariffs: input.preserveHouseholdTariffs,
    idempotencyKey: input.idempotencyKey,
  };
}

async function assertBillingYearChairman(
  database: AppDatabase,
  principal: Principal,
  businessDate: string,
) {
  const rtUnitId = principal.rtUnitId;
  if (
    principal.role !== "rt_chairman" ||
    !rtUnitId ||
    !canPerform(principal, "billing:generate", { rtUnitId }) ||
    !canPerform(principal, "fee_rate:manage", { rtUnitId })
  ) {
    throw new ChairmanBillingYearForbiddenError("Pembukaan tahun tagihan hanya tersedia untuk Ketua RT aktif.");
  }
  try {
    return await assertActiveChairman(database, principal, businessDate);
  } catch {
    throw new ChairmanBillingYearForbiddenError("Pembukaan tahun tagihan hanya tersedia untuk Ketua RT aktif.");
  }
}

async function resolvePriorYearHouseholdTariffs(
  db: DbLike,
  rtUnitId: string,
  targetYear: number,
  householdIds: string[],
): Promise<{
  carriedByHousehold: Map<string, number>;
  latestPriorGlobalAmount: number | null;
  hasPriorYear: boolean;
}> {
  const carriedByHousehold = new Map<string, number>();
  const [priorYear] = await db
    .select({ id: billingYears.id, year: billingYears.year })
    .from(billingYears)
    .where(and(eq(billingYears.rtUnitId, rtUnitId), eq(billingYears.year, targetYear - 1)))
    .limit(1);

  if (!priorYear) {
    return { carriedByHousehold, latestPriorGlobalAmount: null, hasPriorYear: false };
  }

  const priorRates = await db
    .select({
      householdId: feeRates.householdId,
      effectiveMonth: feeRates.effectiveMonth,
      monthlyAmount: feeRates.monthlyAmount,
    })
    .from(feeRates)
    .where(and(eq(feeRates.rtUnitId, rtUnitId), eq(feeRates.billingYearId, priorYear.id)))
    .orderBy(desc(feeRates.effectiveMonth));

  const latestPriorGlobalAmount =
    priorRates.find((rate) => rate.householdId === null)?.monthlyAmount ?? null;

  if (householdIds.length === 0) {
    return { carriedByHousehold, latestPriorGlobalAmount, hasPriorYear: true };
  }

  const priorDues = await db
    .select({
      householdId: monthlyDues.householdId,
      month: monthlyDues.month,
      amount: monthlyDues.amount,
      recordedAmount: monthlyDueRecordingCorrections.recordedAmount,
    })
    .from(monthlyDues)
    .leftJoin(
      monthlyDueRecordingCorrections,
      and(
        eq(monthlyDueRecordingCorrections.monthlyDueId, monthlyDues.id),
        eq(monthlyDueRecordingCorrections.rtUnitId, monthlyDues.rtUnitId),
        eq(monthlyDueRecordingCorrections.householdId, monthlyDues.householdId),
      ),
    )
    .where(
      and(
        eq(monthlyDues.rtUnitId, rtUnitId),
        eq(monthlyDues.billingYearId, priorYear.id),
        inArray(monthlyDues.householdId, householdIds),
      ),
    )
    .orderBy(asc(monthlyDues.householdId), desc(monthlyDues.month));

  // Highest priority: recorded correction from latest month of prior year, then latest positive due amount.
  for (const row of priorDues) {
    if (carriedByHousehold.has(row.householdId)) continue;
    const effective = row.recordedAmount ?? (row.amount > 0 ? row.amount : null);
    if (effective !== null && Number.isSafeInteger(effective) && effective > 0) {
      carriedByHousehold.set(row.householdId, effective);
    }
  }

  // Fallback for households that have a household-specific fee rate in prior year without generated positive dues.
  for (const rate of priorRates) {
    if (!rate.householdId) continue;
    if (!householdIds.includes(rate.householdId)) continue;
    if (!carriedByHousehold.has(rate.householdId) && rate.monthlyAmount > 0) {
      carriedByHousehold.set(rate.householdId, rate.monthlyAmount);
    }
  }

  return { carriedByHousehold, latestPriorGlobalAmount, hasPriorYear: true };
}

export async function previewNextBillingYear(
  database: AppDatabase,
  principal: Principal,
  businessDate = jakartaBusinessDate(),
): Promise<NextBillingYearPreview> {
  const { rtUnitId } = await assertBillingYearChairman(database, principal, businessDate);
  const currentJakartaYear = Number(businessDate.slice(0, 4));

  const years = await database
    .select({ id: billingYears.id, year: billingYears.year, status: billingYears.status })
    .from(billingYears)
    .where(eq(billingYears.rtUnitId, rtUnitId))
    .orderBy(desc(billingYears.year));

  const currentOpen = years.find((item) => item.status === "open") ?? null;
  const latestYear = years[0] ?? null;
  const candidateDraft =
    years
      .filter((item) => item.status === "draft" && item.year >= (currentOpen?.year ?? currentJakartaYear))
      .sort((a, b) => a.year - b.year)[0] ?? null;

  const suggestedYear = candidateDraft
    ? candidateDraft.year
    : latestYear
      ? latestYear.year + 1
      : currentJakartaYear;

  const targetHouseholds = await database
    .select({ id: households.id })
    .from(households)
    .where(
      and(
        eq(households.rtUnitId, rtUnitId),
        eq(households.status, "active"),
        lte(households.startsOn, `${suggestedYear}-12-31`),
        or(isNull(households.endsOn), gte(households.endsOn, `${suggestedYear}-01-01`)),
      ),
    );

  const householdIds = targetHouseholds.map((row) => row.id);
  const { carriedByHousehold, latestPriorGlobalAmount, hasPriorYear } =
    await resolvePriorYearHouseholdTariffs(database, rtUnitId, suggestedYear, householdIds);

  const countsByAmount = new Map<number, number>();
  for (const householdId of householdIds) {
    const amount = carriedByHousehold.get(householdId) ?? latestPriorGlobalAmount;
    if (amount && amount > 0) {
      countsByAmount.set(amount, (countsByAmount.get(amount) ?? 0) + 1);
    }
  }

  const tariffBreakdown = [...countsByAmount.entries()]
    .map(([monthlyAmount, householdCount]) => ({ monthlyAmount, householdCount }))
    .sort((left, right) => right.householdCount - left.householdCount || left.monthlyAmount - right.monthlyAmount);

  const suggestedBaseMonthlyAmount =
    tariffBreakdown[0]?.monthlyAmount ?? latestPriorGlobalAmount ?? 40_000;

  return {
    currentOpenYear: currentOpen ? { id: currentOpen.id, year: currentOpen.year } : null,
    suggestedYear,
    existingDraftYear: candidateDraft ? { id: candidateDraft.id, year: candidateDraft.year } : null,
    activeHouseholdCount: householdIds.length,
    suggestedBaseMonthlyAmount,
    tariffBreakdown,
    hasPriorYear,
  };
}

export async function openBillingYear(
  database: AppDatabase,
  principal: Principal,
  input: OpenBillingYearInput,
  businessDate = jakartaBusinessDate(),
): Promise<OpenBillingYearResult> {
  const normalized = normalizeOpenInput(input);
  const { rtUnitId, appAccountId } = await assertBillingYearChairman(database, principal, businessDate);
  const fingerprint = requestFingerprint({
    year: normalized.year,
    baseMonthlyAmount: normalized.baseMonthlyAmount,
    preserveHouseholdTariffs: normalized.preserveHouseholdTariffs,
  });

  return database.transaction(async (transaction) => {
    // Serialize year transitions per RT.
    const existingYears = await transaction
      .select({ id: billingYears.id, year: billingYears.year, status: billingYears.status })
      .from(billingYears)
      .where(eq(billingYears.rtUnitId, rtUnitId))
      .orderBy(desc(billingYears.year))
      .for("update");

    // Check idempotency key on the global January rate first.
    const [existingRateByKey] = await transaction
      .select({
        billingYearId: feeRates.billingYearId,
        monthlyAmount: feeRates.monthlyAmount,
        requestFingerprint: feeRates.requestFingerprint,
      })
      .from(feeRates)
      .where(
        and(
          eq(feeRates.rtUnitId, rtUnitId),
          eq(feeRates.createdByAccountId, appAccountId),
          eq(feeRates.idempotencyKey, normalized.idempotencyKey),
        ),
      )
      .limit(1);

    if (existingRateByKey) {
      if (existingRateByKey.requestFingerprint !== fingerprint) {
        throw new ChairmanBillingYearIdempotencyConflictError(
          "Kunci permintaan ini sudah dipakai untuk data pembukaan tahun yang berbeda.",
        );
      }
      const matchedYear = existingYears.find((item) => item.id === existingRateByKey.billingYearId);
      if (!matchedYear || matchedYear.status !== "open") {
        throw new ChairmanBillingYearConflictError("Status tahun tagihan telah berubah.");
      }
      const existingDueRows = await transaction
        .select({ householdId: monthlyDues.householdId })
        .from(monthlyDues)
        .where(and(eq(monthlyDues.rtUnitId, rtUnitId), eq(monthlyDues.billingYearId, matchedYear.id)));
      const distinctHouseholds = new Set(existingDueRows.map((row) => row.householdId));
      const carriedRows = await transaction
        .select({ id: feeRates.id })
        .from(feeRates)
        .where(
          and(
            eq(feeRates.rtUnitId, rtUnitId),
            eq(feeRates.billingYearId, matchedYear.id),
            eq(feeRates.effectiveMonth, 1),
          ),
        );
      return {
        id: matchedYear.id,
        year: matchedYear.year,
        status: "open",
        closedPriorYear: null,
        baseMonthlyAmount: existingRateByKey.monthlyAmount,
        generatedHouseholdCount: distinctHouseholds.size,
        generatedDueCount: existingDueRows.length,
        carriedTariffCount: Math.max(0, carriedRows.length - 1),
        idempotentReplay: true,
      };
    }

    const existingTarget = existingYears.find((item) => item.year === normalized.year) ?? null;
    if (existingTarget?.status === "closed") {
      throw new ChairmanBillingYearConflictError(
        `Tahun tagihan ${normalized.year} sudah ditutup dan tidak dapat dibuka kembali.`,
      );
    }
    if (existingTarget?.status === "open") {
      throw new ChairmanBillingYearConflictError(`Tahun tagihan ${normalized.year} sudah terbuka.`);
    }

    const currentOpen = existingYears.find((item) => item.status === "open") ?? null;
    if (currentOpen && normalized.year < currentOpen.year) {
      throw new ChairmanBillingYearConflictError(
        `Tidak dapat membuka tahun ${normalized.year} karena tahun ${currentOpen.year} sudah aktif.`,
      );
    }
    if (`${normalized.year}-01` <= businessDate.slice(0, 7)) {
      throw new ChairmanBillingYearConflictError(
        `Pembukaan tahun tagihan ${normalized.year} perlu dilakukan sebelum Januari ${normalized.year} dimulai.`,
      );
    }

    const [settings] = await transaction
      .select({ dueDay: rtSettings.dueDay })
      .from(rtSettings)
      .where(eq(rtSettings.rtUnitId, rtUnitId))
      .limit(1);
    if (!settings) {
      throw new ChairmanBillingYearInvariantError("Pengaturan tagihan RT belum tersedia.");
    }

    // Close the previous open billing year so the single-open-year invariant holds.
    let closedPriorYear: number | null = null;
    if (currentOpen) {
      await transaction
        .update(billingYears)
        .set({ status: "closed" })
        .where(and(eq(billingYears.id, currentOpen.id), eq(billingYears.status, "open")));
      closedPriorYear = currentOpen.year;
    }

    // Create or open the target billing year.
    let targetYearId: string;
    if (existingTarget) {
      const [opened] = await transaction
        .update(billingYears)
        .set({ status: "open" })
        .where(and(eq(billingYears.id, existingTarget.id), eq(billingYears.status, "draft")))
        .returning({ id: billingYears.id });
      if (!opened) {
        throw new ChairmanBillingYearConflictError("Status tahun tagihan berubah sebelum pembukaan selesai.");
      }
      targetYearId = opened.id;
    } else {
      const [createdYear] = await transaction
        .insert(billingYears)
        .values({
          rtUnitId,
          year: normalized.year,
          status: "open",
        })
        .returning({ id: billingYears.id });
      if (!createdYear) {
        throw new ChairmanBillingYearInvariantError("Tahun tagihan baru tidak dapat dibuat.");
      }
      targetYearId = createdYear.id;
    }

    // Ensure global January fee rate exists for the newly opened year.
    const existingYearRates = await transaction
      .select({
        id: feeRates.id,
        householdId: feeRates.householdId,
        effectiveMonth: feeRates.effectiveMonth,
        monthlyAmount: feeRates.monthlyAmount,
      })
      .from(feeRates)
      .where(and(eq(feeRates.rtUnitId, rtUnitId), eq(feeRates.billingYearId, targetYearId)));

    const hasGlobalJanuaryRate = existingYearRates.some(
      (rate) => rate.householdId === null && rate.effectiveMonth === 1,
    );
    if (!hasGlobalJanuaryRate) {
      const [createdGlobalRate] = await transaction
        .insert(feeRates)
        .values({
          rtUnitId,
          billingYearId: targetYearId,
          householdId: null,
          effectiveMonth: 1,
          monthlyAmount: normalized.baseMonthlyAmount,
          createdByAccountId: appAccountId,
          createdByAccountType: "official",
          idempotencyKey: normalized.idempotencyKey,
          requestFingerprint: fingerprint,
        })
        .returning({ id: feeRates.id });
      if (!createdGlobalRate) {
        throw new ChairmanBillingYearInvariantError("Tarif dasar Januari tidak dapat disimpan.");
      }
      await appendAuditEvent(transaction, {
        actorAppAccountId: appAccountId,
        action: "fee_rate.created",
        entityType: "fee_rate",
        entityId: createdGlobalRate.id,
        reason: null,
        context: { period: `${normalized.year}-01`, monthlyAmount: normalized.baseMonthlyAmount },
      });
    }

    // Load all households overlapping the target billing year.
    const overlappingHouseholds = await transaction
      .select({
        id: households.id,
        status: households.status,
        startsOn: households.startsOn,
        endsOn: households.endsOn,
      })
      .from(households)
      .where(
        and(
          eq(households.rtUnitId, rtUnitId),
          lte(households.startsOn, `${normalized.year}-12-31`),
          or(isNull(households.endsOn), gte(households.endsOn, `${normalized.year}-01-01`)),
        ),
      )
      .orderBy(asc(households.id));

    const householdIds = overlappingHouseholds.map((row) => row.id);
    let carriedTariffCount = 0;

    if (normalized.preserveHouseholdTariffs && householdIds.length > 0) {
      const { carriedByHousehold } = await resolvePriorYearHouseholdTariffs(
        transaction as unknown as DbLike,
        rtUnitId,
        normalized.year,
        householdIds,
      );
      const alreadyScheduledHouseholdIds = new Set(
        existingYearRates
          .filter((rate) => rate.effectiveMonth === 1 && rate.householdId !== null)
          .map((rate) => rate.householdId!),
      );

      for (const household of overlappingHouseholds) {
        if (alreadyScheduledHouseholdIds.has(household.id)) continue;
        const carriedAmount = carriedByHousehold.get(household.id);
        if (!carriedAmount || carriedAmount === normalized.baseMonthlyAmount) continue;

        const householdRateFingerprint = createHash("sha256")
          .update(
            JSON.stringify({
              version: 1,
              purpose: "billing-year-rollover-household-tariff",
              billingYearId: targetYearId,
              householdId: household.id,
              monthlyAmount: carriedAmount,
            }),
          )
          .digest("hex");

        const [createdHouseholdRate] = await transaction
          .insert(feeRates)
          .values({
            rtUnitId,
            billingYearId: targetYearId,
            householdId: household.id,
            effectiveMonth: 1,
            monthlyAmount: carriedAmount,
            createdByAccountId: appAccountId,
            createdByAccountType: "official",
            idempotencyKey: randomUUID(),
            requestFingerprint: householdRateFingerprint,
          })
          .returning({ id: feeRates.id });

        if (!createdHouseholdRate) {
          throw new ChairmanBillingYearInvariantError("Tarif penerusan rumah tidak dapat disimpan.");
        }
        carriedTariffCount += 1;
        await appendAuditEvent(transaction, {
          actorAppAccountId: appAccountId,
          action: "fee_rate.created",
          entityType: "fee_rate",
          entityId: createdHouseholdRate.id,
          reason: null,
          context: { period: `${normalized.year}-01`, monthlyAmount: carriedAmount },
        });
      }
    }

    // Reload all target year rates so buildAnnualDues has the complete global + per-household schedule.
    const allTargetRates = await transaction
      .select({
        id: feeRates.id,
        effectiveMonth: feeRates.effectiveMonth,
        monthlyAmount: feeRates.monthlyAmount,
        householdId: feeRates.householdId,
      })
      .from(feeRates)
      .where(and(eq(feeRates.rtUnitId, rtUnitId), eq(feeRates.billingYearId, targetYearId)))
      .orderBy(asc(feeRates.effectiveMonth));

    let generatedHouseholdCount = 0;
    let generatedDueCount = 0;

    for (const household of overlappingHouseholds) {
      const applicableRates = allTargetRates.filter(
        (rate) => rate.householdId === null || rate.householdId === household.id,
      );
      const proposedDues = buildAnnualDues({
        rtUnitId,
        householdId: household.id,
        billingYearId: targetYearId,
        year: normalized.year,
        householdStartsOn: household.startsOn,
        householdEndsOn: household.endsOn,
        dueDay: settings.dueDay,
        feeRates: applicableRates,
      });

      const inserted = await transaction
        .insert(monthlyDues)
        .values(proposedDues)
        .onConflictDoNothing({
          target: [monthlyDues.householdId, monthlyDues.billingYearId, monthlyDues.month],
        })
        .returning({ id: monthlyDues.id });

      if (inserted.length > 0) {
        generatedHouseholdCount += 1;
        generatedDueCount += inserted.length;
      }
    }

    await appendAuditEvent(transaction, {
      actorAppAccountId: appAccountId,
      action: "billing_year.opened",
      entityType: "billing_year",
      entityId: targetYearId,
      reason: null,
      context: {
        year: normalized.year,
        baseMonthlyAmount: normalized.baseMonthlyAmount,
        carriedTariffCount,
        generatedHouseholdCount,
        generatedDueCount,
      },
    });

    return {
      id: targetYearId,
      year: normalized.year,
      status: "open",
      closedPriorYear,
      baseMonthlyAmount: normalized.baseMonthlyAmount,
      generatedHouseholdCount,
      generatedDueCount,
      carriedTariffCount,
      idempotentReplay: false,
    };
  });
}
