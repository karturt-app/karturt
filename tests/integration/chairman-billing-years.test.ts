import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { AppDatabase } from "../../src/db/client";
import {
  appAccounts,
  auditEvents,
  billingYears,
  monthlyDueRecordingCorrections,
  monthlyDues,
} from "../../src/db/schema";
import { activateBillingYear } from "../../src/lib/billing/activation";
import { generateHouseholdDues } from "../../src/lib/billing/generator";
import {
  ChairmanBillingYearConflictError,
  ChairmanBillingYearForbiddenError,
  openBillingYear,
  previewNextBillingYear,
} from "../../src/lib/billing/chairman-billing-years";
import { createHouseholdResident } from "../../src/lib/households/lifecycle";
import { jakartaBusinessDate } from "../../src/lib/officials/lifecycle";
import type { Principal } from "../../src/lib/auth/permissions";
import {
  createFeeRateFixture,
  createHousehold,
  createRt,
  createTestDatabase,
  ensureTestChairman,
} from "../helpers/database";

describe("chairman billing year rollover (e.g. 2026 -> 2027)", () => {
  let testDatabase: Awaited<ReturnType<typeof createTestDatabase>>;

  beforeAll(async () => {
    testDatabase = await createTestDatabase();
  });

  afterAll(async () => {
    if (testDatabase) await testDatabase.close();
  });

  it("previews prior tariff groups, closes current year, opens next year, carries forward custom & corrected tariffs, and generates 12 monthly dues", async () => {
    const { db } = testDatabase;
    const today = jakartaBusinessDate();
    const currentYear = Number(today.slice(0, 4));
    const nextYear = currentYear + 1;

    const rtUnitId = await createRt(db);
    const appAccountId = await ensureTestChairman(db, rtUnitId);
    const [chairAccount] = await db
      .select({ authUserId: appAccounts.authUserId, personId: appAccounts.personId })
      .from(appAccounts)
      .where(eq(appAccounts.id, appAccountId))
      .limit(1);
    const chairman: Principal = {
      authUserId: chairAccount!.authUserId,
      appAccountId,
      role: "rt_chairman",
      rtUnitId,
      householdId: null,
      personId: chairAccount!.personId,
    };

    const houseStandard = await createHousehold(db, rtUnitId, {
      number: "A-01",
      startsOn: `${currentYear}-01-01`,
    });
    const houseCorrected = await createHousehold(db, rtUnitId, {
      number: "BLOKD1",
      startsOn: `${currentYear}-01-01`,
    });

    const [priorYear] = await db
      .insert(billingYears)
      .values({ rtUnitId, year: currentYear })
      .returning({ id: billingYears.id });
    await createFeeRateFixture(db, {
      rtUnitId,
      billingYearId: priorYear!.id,
      effectiveMonth: 1,
      monthlyAmount: 40_000,
    });
    await activateBillingYear(db as unknown as AppDatabase, chairman, { billingYearId: priorYear!.id });
    for (const h of [houseStandard, houseCorrected]) {
      await generateHouseholdDues(db as unknown as AppDatabase, chairman, {
        householdId: h.householdId,
        billingYearId: priorYear!.id,
      });
    }

    // Create a new house with a custom non-preset tariff (Rp 35.000) in the current month.
    const houseCustom = await createHouseholdResident(
      db as unknown as AppDatabase,
      chairman,
      {
        newHouse: { number: "A-02", label: "Rumah Tarif Khusus" },
        newHouseMonthlyAmount: 35_000,
        startsOn: today,
        fullName: "Warga Tarif Khusus",
        initialPin: "482913",
      },
      today,
    );

    const [correctedDecDue] = await db
      .select({ id: monthlyDues.id })
      .from(monthlyDues)
      .where(and(eq(monthlyDues.householdId, houseCorrected.householdId), eq(monthlyDues.month, 12)));
    await db.insert(monthlyDueRecordingCorrections).values({
      rtUnitId,
      householdId: houseCorrected.householdId,
      monthlyDueId: correctedDecDue!.id,
      recordedAmount: 50_000,
      collectionTargetAmount: 50_000,
      correctionCode: "2026_household_tariff_recording_v1",
    });

    const preview = await previewNextBillingYear(db as unknown as AppDatabase, chairman, today);
    expect(preview).toMatchObject({
      currentOpenYear: { id: priorYear!.id, year: currentYear },
      suggestedYear: nextYear,
      activeHouseholdCount: 4,
      hasPriorYear: true,
    });
    expect(preview.tariffBreakdown).toEqual(
      expect.arrayContaining([
        { monthlyAmount: 35_000, householdCount: 1 },
        { monthlyAmount: 40_000, householdCount: 2 },
        { monthlyAmount: 50_000, householdCount: 1 },
      ]),
    );

    const idemKey = randomUUID();
    const opened = await openBillingYear(
      db as unknown as AppDatabase,
      chairman,
      {
        year: nextYear,
        baseMonthlyAmount: 40_000,
        preserveHouseholdTariffs: true,
        idempotencyKey: idemKey,
      },
      today,
    );

    expect(opened).toMatchObject({
      year: nextYear,
      status: "open",
      closedPriorYear: currentYear,
      baseMonthlyAmount: 40_000,
      generatedHouseholdCount: 4,
      generatedDueCount: 48,
      carriedTariffCount: 2,
      idempotentReplay: false,
    });

    // Idempotent replay returns same result without duplicating rows.
    const replayed = await openBillingYear(
      db as unknown as AppDatabase,
      chairman,
      {
        year: nextYear,
        baseMonthlyAmount: 40_000,
        preserveHouseholdTariffs: true,
        idempotencyKey: idemKey,
      },
      today,
    );
    expect(replayed.idempotentReplay).toBe(true);
    expect(replayed.id).toBe(opened.id);

    // Confirm prior year is closed and next year is open.
    const [closedPrior] = await db
      .select({ status: billingYears.status })
      .from(billingYears)
      .where(eq(billingYears.id, priorYear!.id));
    expect(closedPrior?.status).toBe("closed");

    // Verify next year monthly dues carry exact tariffs per house.
    const duesStandard = await db
      .select({ amount: monthlyDues.amount })
      .from(monthlyDues)
      .where(and(eq(monthlyDues.billingYearId, opened.id), eq(monthlyDues.householdId, houseStandard.householdId)));
    const duesCustom = await db
      .select({ amount: monthlyDues.amount })
      .from(monthlyDues)
      .where(and(eq(monthlyDues.billingYearId, opened.id), eq(monthlyDues.householdId, houseCustom.householdId)));
    const duesCorrected = await db
      .select({ amount: monthlyDues.amount })
      .from(monthlyDues)
      .where(and(eq(monthlyDues.billingYearId, opened.id), eq(monthlyDues.householdId, houseCorrected.householdId)));

    expect(duesStandard).toHaveLength(12);
    expect(duesStandard.every((row) => row.amount === 40_000)).toBe(true);
    expect(duesCustom).toHaveLength(12);
    expect(duesCustom.every((row) => row.amount === 35_000)).toBe(true);
    expect(duesCorrected).toHaveLength(12);
    expect(duesCorrected.every((row) => row.amount === 50_000)).toBe(true);

    // Audit event recorded.
    const [audit] = await db
      .select({ action: auditEvents.action, entityType: auditEvents.entityType })
      .from(auditEvents)
      .where(and(eq(auditEvents.entityId, opened.id), eq(auditEvents.action, "billing_year.opened")));
    expect(audit).toEqual({ action: "billing_year.opened", entityType: "billing_year" });

    // Opening nextYear again with a new key is rejected as conflict.
    await expect(
      openBillingYear(
        db as unknown as AppDatabase,
        chairman,
        {
          year: nextYear,
          baseMonthlyAmount: 40_000,
          preserveHouseholdTariffs: true,
          idempotencyKey: randomUUID(),
        },
        today,
      ),
    ).rejects.toThrow(ChairmanBillingYearConflictError);

    // Non-chairman roles are forbidden.
    await expect(
      previewNextBillingYear(db as unknown as AppDatabase, { ...chairman, role: "treasurer" }),
    ).rejects.toThrow(ChairmanBillingYearForbiddenError);
  });
});
