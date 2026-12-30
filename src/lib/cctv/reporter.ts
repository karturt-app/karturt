import { eq } from "drizzle-orm";
import type { AppDatabase } from "@/db/client";
import { appAccounts } from "@/db/schema";
import type { Principal } from "@/lib/auth/permissions";
import { getResidentProfile } from "@/lib/billing/resident-profile";

/**
 * Resolves the authoritative reporter label from the logged-in account so
 * citizens cannot spoof another house or resident when filing a report.
 */
export async function resolveLockedReporterLabel(
  db: AppDatabase,
  principal: Principal,
): Promise<string> {
  if (principal.role === "resident") {
    try {
      const profile = await getResidentProfile(db, principal);
      if (profile.houseNumber?.trim()) {
        return profile.houseNumber.trim();
      }
    } catch {
      // Fallback to loginIdentifier below.
    }
  }

  if (principal.role === "rt_chairman") return "Ketua RT.05";
  if (principal.role === "treasurer") return "Bendahara RT.05";
  if (principal.role === "system_admin") return "Admin RT.05";

  try {
    const [account] = await db
      .select({ loginIdentifier: appAccounts.loginIdentifier })
      .from(appAccounts)
      .where(eq(appAccounts.id, principal.appAccountId))
      .limit(1);
    if (account?.loginIdentifier?.trim()) {
      return account.loginIdentifier.trim();
    }
  } catch {
    // Fallback below.
  }

  return "Warga RT.05";
}
