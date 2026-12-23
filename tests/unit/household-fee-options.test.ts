import { describe, expect, it } from "vitest";
import {
  isNewHouseholdMonthlyFeeOption,
  isValidNewHouseholdMonthlyFee,
  NEW_HOUSEHOLD_MONTHLY_FEE_OPTIONS,
} from "@/lib/households/fee-options";

describe("new-household monthly fee options", () => {
  it("keeps the four preset options and accepts custom positive whole-rupiah amounts", () => {
    expect(NEW_HOUSEHOLD_MONTHLY_FEE_OPTIONS).toEqual([25_000, 32_000, 40_000, 50_000]);
    for (const amount of NEW_HOUSEHOLD_MONTHLY_FEE_OPTIONS) {
      expect(isNewHouseholdMonthlyFeeOption(amount)).toBe(true);
      expect(isValidNewHouseholdMonthlyFee(amount)).toBe(true);
    }
    expect(isNewHouseholdMonthlyFeeOption(30_000)).toBe(false);
    expect(isNewHouseholdMonthlyFeeOption("25000")).toBe(false);

    expect(isValidNewHouseholdMonthlyFee(35_000)).toBe(true);
    expect(isValidNewHouseholdMonthlyFee(75_000)).toBe(true);
    expect(isValidNewHouseholdMonthlyFee(0)).toBe(false);
    expect(isValidNewHouseholdMonthlyFee(-10_000)).toBe(false);
    expect(isValidNewHouseholdMonthlyFee(35_000.5)).toBe(false);
    expect(isValidNewHouseholdMonthlyFee("35000")).toBe(false);
  });
});
