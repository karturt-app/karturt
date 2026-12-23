export const NEW_HOUSEHOLD_MONTHLY_FEE_OPTIONS = [25_000, 32_000, 40_000, 50_000] as const;
export const MAX_NEW_HOUSEHOLD_MONTHLY_FEE = 2_147_483_647;

export type NewHouseholdMonthlyFeeOption = typeof NEW_HOUSEHOLD_MONTHLY_FEE_OPTIONS[number];

export function isNewHouseholdMonthlyFeeOption(value: unknown): value is NewHouseholdMonthlyFeeOption {
  return typeof value === "number" && NEW_HOUSEHOLD_MONTHLY_FEE_OPTIONS.some((option) => option === value);
}

export function isValidNewHouseholdMonthlyFee(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value > 0 &&
    value <= MAX_NEW_HOUSEHOLD_MONTHLY_FEE
  );
}
