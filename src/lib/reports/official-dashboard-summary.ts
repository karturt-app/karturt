import { and, desc, eq, sql } from "drizzle-orm";
import type { AppDatabase } from "@/db/client";
import { billingYears, households } from "@/db/schema";
import type { Principal } from "@/lib/auth/permissions";
import { jakartaBusinessDate } from "@/lib/officials/lifecycle";
import { getRtFinancialReport } from "@/lib/reports/rt-financial-report";

const monthNames = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
] as const;

export interface OfficialDashboardSummary {
  activeBillingYear: number | null;
  reportYear: number;
  activeHouseholdCount: number;
  currentMonthLabel: string;
  currentMonthReceived: number;
  currentMonthEffectiveTarget: number;
  currentMonthRealizationPct: number;
  overdueTotalAmount: number;
  overdueHouseholdCount: number;
  overduePeriodCount: number;
  showYearEndReminder: boolean;
  nextYearToOpen: number | null;
}

export async function getOfficialDashboardSummary(
  database: AppDatabase,
  principal: Principal,
  businessDate = jakartaBusinessDate(),
): Promise<OfficialDashboardSummary | null> {
  if ((principal.role !== "rt_chairman" && principal.role !== "treasurer") || !principal.rtUnitId) {
    return null;
  }

  const rtUnitId = principal.rtUnitId;
  const currentYear = Number(businessDate.slice(0, 4));
  const currentMonth = Number(businessDate.slice(5, 7));

  const [yearRows, activeHouseRow] = await Promise.all([
    database
      .select({ year: billingYears.year, status: billingYears.status })
      .from(billingYears)
      .where(eq(billingYears.rtUnitId, rtUnitId))
      .orderBy(desc(billingYears.year)),
    database
      .select({ count: sql<number>`count(*)::int` })
      .from(households)
      .where(and(eq(households.rtUnitId, rtUnitId), eq(households.status, "active"))),
  ]);

  const activeYearRow = yearRows.find((row) => row.status === "open") ?? null;
  const activeBillingYear = activeYearRow?.year ?? null;
  const activeHouseholdCount = activeHouseRow[0]?.count ?? 0;

  const nextYear = currentYear + 1;
  const hasNextYear = yearRows.some((row) => row.year === nextYear);
  const showYearEndReminder =
    principal.role === "rt_chairman" && currentMonth === 12 && !hasNextYear;

  const reportYear = yearRows.some((row) => row.year === currentYear)
    ? currentYear
    : (activeBillingYear ?? yearRows[0]?.year ?? currentYear);

  try {
    const report = await getRtFinancialReport(database, principal, {
      year: reportYear,
      businessDate,
    });
    const focusMonth = reportYear === currentYear ? currentMonth : 1;
    const monthRow = report.monthly.find((item) => item.month === focusMonth);
    const currentMonthReceived = monthRow
      ? monthRow.received + monthRow.openingBalanceReceived
      : 0;
    const currentMonthEffectiveTarget = monthRow?.effectiveTarget ?? 0;
    const realized = monthRow
      ? monthRow.received + monthRow.openingBalanceReceived + monthRow.waived
      : 0;
    const currentMonthRealizationPct =
      currentMonthEffectiveTarget > 0
        ? Math.min(100, Math.round((realized / currentMonthEffectiveTarget) * 100))
        : 0;

    return {
      activeBillingYear,
      reportYear,
      activeHouseholdCount,
      currentMonthLabel: `${monthNames[focusMonth - 1]} ${reportYear}`,
      currentMonthReceived,
      currentMonthEffectiveTarget,
      currentMonthRealizationPct,
      overdueTotalAmount: report.arrears.totalOutstanding,
      overdueHouseholdCount: report.arrears.householdCount,
      overduePeriodCount: report.arrears.count,
      showYearEndReminder,
      nextYearToOpen: showYearEndReminder ? nextYear : null,
    };
  } catch {
    return {
      activeBillingYear,
      reportYear,
      activeHouseholdCount,
      currentMonthLabel: `${monthNames[currentMonth - 1]} ${currentYear}`,
      currentMonthReceived: 0,
      currentMonthEffectiveTarget: 0,
      currentMonthRealizationPct: 0,
      overdueTotalAmount: 0,
      overdueHouseholdCount: 0,
      overduePeriodCount: 0,
      showYearEndReminder,
      nextYearToOpen: showYearEndReminder ? nextYear : null,
    };
  }
}
