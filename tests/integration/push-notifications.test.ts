import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { AppDatabase } from "../../src/db/client";
import { appAccounts, pushSubscriptions } from "../../src/db/schema";
import type { Principal } from "../../src/lib/auth/permissions";
import {
  countAccountPushSubscriptions,
  notifyAllRtPush,
  PushValidationError,
  removePushSubscription,
  savePushSubscription,
} from "../../src/lib/push/service";
import {
  createAuthUser,
  createHousehold,
  createRt,
  createTestDatabase,
  ensureTestChairman,
} from "../helpers/database";

describe("Portal RT.05 Web Push subscriptions", () => {
  let testDatabase: Awaited<ReturnType<typeof createTestDatabase>>;

  beforeAll(async () => {
    testDatabase = await createTestDatabase();
  });

  afterAll(async () => {
    if (testDatabase) await testDatabase.close();
  });

  it("saves, deduplicates by endpoint, enforces account-scoped removal, rejects non-HTTPS endpoints, and degrades gracefully when VAPID env is unset", async () => {
    const { db } = testDatabase;
    const appDb = db as unknown as AppDatabase;

    const rtUnitId = await createRt(db);
    const chairmanAccountId = await ensureTestChairman(db, rtUnitId);
    const [chairAccount] = await db
      .select({ authUserId: appAccounts.authUserId, personId: appAccounts.personId })
      .from(appAccounts)
      .where(eq(appAccounts.id, chairmanAccountId))
      .limit(1);

    const household = await createHousehold(db, rtUnitId, { number: "C-01" });
    const residentUser = await createAuthUser(db, "Warga C-01 Push");
    const [residentAccount] = await db
      .insert(appAccounts)
      .values({
        rtUnitId,
        authUserId: residentUser.id,
        accountType: "resident",
        loginIdentifier: `res-push-${randomUUID().slice(0, 8)}`,
        personId: household.personId,
        householdId: household.householdId,
      })
      .returning({ id: appAccounts.id });

    const resident: Principal = {
      authUserId: residentUser.id,
      appAccountId: residentAccount!.id,
      role: "resident",
      rtUnitId,
      householdId: household.householdId,
      personId: household.personId,
    };

    const chairman: Principal = {
      authUserId: chairAccount!.authUserId,
      appAccountId: chairmanAccountId,
      role: "rt_chairman",
      rtUnitId,
      householdId: null,
      personId: chairAccount!.personId,
    };

    // Reject insecure HTTP endpoint
    await expect(
      savePushSubscription(appDb, resident, {
        endpoint: "http://fcm.googleapis.com/fcm/send/insecure-endpoint",
        keys: {
          p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM",
          auth: "tBHItJI5svbpez7KI4CCXg",
        },
      }),
    ).rejects.toThrow(PushValidationError);

    const endpoint = "https://fcm.googleapis.com/fcm/send/test-device-rt05-c01";
    const count1 = await savePushSubscription(
      appDb,
      resident,
      {
        endpoint,
        keys: {
          p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM",
          auth: "tBHItJI5svbpez7KI4CCXg",
        },
      },
      "Mozilla/5.0 Android",
    );
    expect(count1).toBe(1);

    // Upsert same endpoint deduplicates cleanly
    const count2 = await savePushSubscription(appDb, resident, {
      endpoint,
      keys: {
        p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM",
        auth: "tBHItJI5svbpez7KI4CCXg",
      },
    });
    expect(count2).toBe(1);

    // Another account cannot delete resident's subscription (IDOR protection)
    await removePushSubscription(appDb, chairman, { endpoint });
    expect(await countAccountPushSubscriptions(appDb, resident)).toBe(1);

    // Dispatch degrades gracefully without throwing when VAPID keys are unset in test env
    const prevPub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    const prevPriv = process.env.VAPID_PRIVATE_KEY;
    delete process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    delete process.env.VAPID_PRIVATE_KEY;
    try {
      const dispatch = await notifyAllRtPush(appDb, rtUnitId, {
        title: "Tes Pengumuman",
        body: "Kerja bakti Minggu pagi",
        url: "/app/info",
      });
      expect(dispatch.configured).toBe(false);
      expect(dispatch.sent).toBe(0);
    } finally {
      if (prevPub !== undefined) process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = prevPub;
      if (prevPriv !== undefined) process.env.VAPID_PRIVATE_KEY = prevPriv;
    }

    // Resident deletes own subscription
    const countAfterDelete = await removePushSubscription(appDb, resident, { endpoint });
    expect(countAfterDelete).toBe(0);

    const remaining = await db
      .select()
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.endpoint, endpoint));
    expect(remaining).toHaveLength(0);
  });
});
