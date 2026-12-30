export const officialMigrationTags = [
  "0000_messy_menace",
  "0001_classy_ricochet",
  "0002_monthly_due_period_guard",
  "0003_due_auth_audit_domain",
  "0004_phase_5_payment_request",
  "0005_phase_5_1_payment_request_items_immutable",
  "0006_phase_6_treasurer_payment_ledger",
  "0007_phase_7_reject_cancel",
  "0008_phase_7_1_post_resolution_lifecycle",
  "0009_phase_8_cash_payment",
  "0010_phase_9_payment_reversal",
  "0011_phase_10_waiver",
  "0012_phase_11_tariff_adjustment",
  "0013_phase_12_household_management",
  "0014_handy_genesis",
  "0015_sheet2_opening_balance_import",
  "0016_phase_14_household_join_month_tariff",
  "0017_phase_14_household_fee_rate_source_scope",
  "0018_0018_household_tariff_recording_correction",
  "0019_portal_rt05_hub",
] as const;

export const officialMigrationCount = officialMigrationTags.length;
export const officialMigrationHeadTag = officialMigrationTags.at(-1)!;
export const officialMigrationSqlNames: readonly string[] = officialMigrationTags.map((tag) => `${tag}.sql`);

export function assertOfficialMigrationSqlNames(actualSqlFileNames: readonly string[]): void {
  const actual = [...actualSqlFileNames];
  const expected = [...officialMigrationSqlNames];
  if (actual.length !== expected.length || actual.some((name, index) => name !== expected[index])) {
    throw new Error(
      `Migration SQL inventory mismatch: expected ${expected.length} official migrations (0000 through ${officialMigrationHeadTag}), received ${actual.length}.`,
    );
  }
}

export function assertOfficialMigrationJournalEntries(
  entries: ReadonlyArray<{ idx: number; tag: string }>,
): void {
  if (entries.length !== officialMigrationCount) {
    throw new Error(
      `Migration journal mismatch: expected ${officialMigrationCount} entries (0000 through ${officialMigrationHeadTag}), received ${entries.length}.`,
    );
  }
  for (let index = 0; index < officialMigrationTags.length; index += 1) {
    const entry = entries[index]!;
    const expectedTag = officialMigrationTags[index]!;
    if (entry.idx !== index || entry.tag !== expectedTag) {
      throw new Error(
        `Migration journal entry ${index} mismatch: expected idx=${index} tag=${expectedTag}, received idx=${entry.idx} tag=${entry.tag}.`,
      );
    }
  }
}
