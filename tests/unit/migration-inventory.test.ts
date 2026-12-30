import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  assertOfficialMigrationJournalEntries,
  assertOfficialMigrationSqlNames,
  officialMigrationCount,
  officialMigrationSqlNames,
  officialMigrationTags,
} from "@/db/migration-chain";

describe("official migration inventory validation", () => {
  it("matches the checked-in SQL files and Drizzle journal in exact order", () => {
    const drizzleDir = resolve(process.cwd(), "drizzle");
    const sqlFiles = readdirSync(drizzleDir)
      .filter((name) => name.endsWith(".sql"))
      .sort();
    const journal = JSON.parse(
      readFileSync(resolve(drizzleDir, "meta/_journal.json"), "utf8"),
    ) as { entries: Array<{ idx: number; tag: string }> };

    expect(officialMigrationCount).toBe(20);
    expect(() => assertOfficialMigrationSqlNames(sqlFiles)).not.toThrow();
    expect(() => assertOfficialMigrationJournalEntries(journal.entries)).not.toThrow();
  });

  it("rejects missing, extra, or reordered SQL migration names", () => {
    const missing = officialMigrationSqlNames.slice(0, -1);
    expect(() => assertOfficialMigrationSqlNames(missing)).toThrow(/mismatch/);

    const extra = [...officialMigrationSqlNames, "0020_unexpected.sql"];
    expect(() => assertOfficialMigrationSqlNames(extra)).toThrow(/mismatch/);

    const swapped = [...officialMigrationSqlNames];
    [swapped[18], swapped[19]] = [swapped[19]!, swapped[18]!];
    expect(() => assertOfficialMigrationSqlNames(swapped)).toThrow(/mismatch/);
  });

  it("rejects missing, extra, or reordered Drizzle journal entries", () => {
    const validEntries = officialMigrationTags.map((tag, idx) => ({ idx, tag }));
    expect(() => assertOfficialMigrationJournalEntries(validEntries)).not.toThrow();

    expect(() => assertOfficialMigrationJournalEntries(validEntries.slice(0, -1))).toThrow(/mismatch/);
    expect(() =>
      assertOfficialMigrationJournalEntries([
        ...validEntries,
        { idx: validEntries.length, tag: "0020_unexpected" },
      ]),
    ).toThrow(/mismatch/);

    const swapped = validEntries.map((entry) => ({ ...entry }));
    const tmpTag = swapped[18]!.tag;
    swapped[18]!.tag = swapped[19]!.tag;
    swapped[19]!.tag = tmpTag;
    expect(() => assertOfficialMigrationJournalEntries(swapped)).toThrow(/mismatch/);
  });
});
