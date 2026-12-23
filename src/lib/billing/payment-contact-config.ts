export interface ResidentBankTransferConfig {
  bankName: string;
  accountNumber: string;
  accountHolder: string;
}

export function getResidentBankTransferConfig(
  overrides?: Readonly<{
    bankName?: string;
    accountNumber?: string;
    accountHolder?: string;
  }>,
): ResidentBankTransferConfig | null {
  // Literal process.env.NEXT_PUBLIC_* access ensures Next.js inlines values into client bundles.
  const bankName = (overrides?.bankName ?? process.env.NEXT_PUBLIC_RT_BANK_NAME ?? "").trim();
  const accountNumber = (overrides?.accountNumber ?? process.env.NEXT_PUBLIC_RT_BANK_ACCOUNT_NUMBER ?? "").trim();
  const accountHolder = (overrides?.accountHolder ?? process.env.NEXT_PUBLIC_RT_BANK_ACCOUNT_HOLDER ?? "").trim();

  if (!bankName || !accountNumber || !accountHolder) {
    return null;
  }

  return { bankName, accountNumber, accountHolder };
}

export function getConfiguredTreasurerWhatsApp(
  env: Readonly<Record<string, string | undefined>> = process.env,
): string | null {
  const value = env.KARTURT_TREASURER_WHATSAPP?.trim();
  return value ? value : null;
}
