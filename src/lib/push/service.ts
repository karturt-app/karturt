import { and, asc, eq, inArray, sql } from "drizzle-orm";
import webpush from "web-push";
import { z } from "zod";
import type { AppDatabase } from "@/db/client";
import { pushSubscriptions, rtUnits } from "@/db/schema";
import type { AppRole, Principal } from "@/lib/auth/permissions";

export class PushValidationError extends Error {}

export interface PushNotificationPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
}

export interface PushDispatchResult {
  configured: boolean;
  attempted: number;
  sent: number;
  removedExpired: number;
}

function isSafeHttpsEndpoint(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export const savePushSubscriptionSchema = z
  .object({
    endpoint: z
      .string()
      .trim()
      .min(16, "Endpoint notifikasi tidak valid.")
      .max(2048, "Endpoint notifikasi terlalu panjang.")
      .refine(isSafeHttpsEndpoint, {
        message: "Endpoint notifikasi harus menggunakan HTTPS.",
      }),
    keys: z
      .object({
        p256dh: z.string().trim().min(16, "Kunci enkripsi p256dh tidak valid.").max(512),
        auth: z.string().trim().min(8, "Kunci autentikasi tidak valid.").max(256),
      })
      .strict(),
  })
  .strict();

export const removePushSubscriptionSchema = z
  .object({
    endpoint: z.string().trim().min(16).max(2048),
  })
  .strict();

export function getWebPushConfig() {
  const publicKey = (
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ??
    process.env.VAPID_PUBLIC_KEY ??
    ""
  ).trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY ?? "").trim();
  const subject = (process.env.VAPID_SUBJECT ?? "mailto:pengurus@rt05.local").trim();
  const configured = publicKey.length >= 32 && privateKey.length >= 24;
  return { configured, publicKey: configured ? publicKey : null, privateKey, subject };
}

async function resolveRtUnitId(database: AppDatabase, principal: Principal): Promise<string> {
  if (principal.rtUnitId) return principal.rtUnitId;
  const [unit] = await database
    .select({ id: rtUnits.id })
    .from(rtUnits)
    .orderBy(asc(rtUnits.createdAt))
    .limit(1);
  if (!unit) throw new PushValidationError("Unit RT belum tersedia.");
  return unit.id;
}

export async function savePushSubscription(
  database: AppDatabase,
  principal: Principal,
  rawInput: unknown,
  userAgent?: string | null,
) {
  const parsed = savePushSubscriptionSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new PushValidationError(
      parsed.error.issues[0]?.message ?? "Data langganan notifikasi tidak valid.",
    );
  }

  const rtUnitId = await resolveRtUnitId(database, principal);
  const now = new Date();
  const trimmedUa = userAgent ? userAgent.trim().slice(0, 240) : null;

  await database
    .insert(pushSubscriptions)
    .values({
      rtUnitId,
      appAccountId: principal.appAccountId,
      householdId: principal.householdId ?? null,
      role: principal.role,
      endpoint: parsed.data.endpoint,
      p256dh: parsed.data.keys.p256dh,
      auth: parsed.data.keys.auth,
      userAgent: trimmedUa,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: {
        rtUnitId,
        appAccountId: principal.appAccountId,
        householdId: principal.householdId ?? null,
        role: principal.role,
        p256dh: parsed.data.keys.p256dh,
        auth: parsed.data.keys.auth,
        userAgent: trimmedUa,
        updatedAt: now,
      },
    });

  return countAccountPushSubscriptions(database, principal);
}

export async function removePushSubscription(
  database: AppDatabase,
  principal: Principal,
  rawInput: unknown,
) {
  const parsed = removePushSubscriptionSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new PushValidationError("Endpoint notifikasi tidak valid.");
  }

  await database
    .delete(pushSubscriptions)
    .where(
      and(
        eq(pushSubscriptions.endpoint, parsed.data.endpoint),
        eq(pushSubscriptions.appAccountId, principal.appAccountId),
      ),
    );

  return countAccountPushSubscriptions(database, principal);
}

export async function countAccountPushSubscriptions(
  database: AppDatabase,
  principal: Principal,
): Promise<number> {
  const [row] = await database
    .select({ count: sql<number>`count(*)::int` })
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.appAccountId, principal.appAccountId));
  return row?.count ?? 0;
}

async function dispatchToRows(
  database: AppDatabase,
  rows: Array<{ id: string; endpoint: string; p256dh: string; auth: string }>,
  payload: PushNotificationPayload,
): Promise<PushDispatchResult> {
  const config = getWebPushConfig();
  if (!config.configured || !config.publicKey) {
    return { configured: false, attempted: 0, sent: 0, removedExpired: 0 };
  }
  if (rows.length === 0) {
    return { configured: true, attempted: 0, sent: 0, removedExpired: 0 };
  }

  webpush.setVapidDetails(config.subject, config.publicKey, config.privateKey);
  const serialized = JSON.stringify({
    title: payload.title.slice(0, 100),
    body: payload.body.slice(0, 220),
    url: payload.url.startsWith("/") ? payload.url : "/app",
    tag: payload.tag ?? "portal-rt05",
  });

  let sent = 0;
  const expiredIds: string[] = [];

  await Promise.allSettled(
    rows.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          serialized,
          { TTL: 60 * 60 * 6 },
        );
        sent += 1;
      } catch (err: unknown) {
        const statusCode =
          typeof err === "object" && err !== null && "statusCode" in err
            ? Number((err as { statusCode?: unknown }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          expiredIds.push(sub.id);
        }
      }
    }),
  );

  if (expiredIds.length > 0) {
    try {
      await database
        .delete(pushSubscriptions)
        .where(inArray(pushSubscriptions.id, expiredIds));
    } catch {
      // Ignore cleanup failure; expired rows will be retried later.
    }
  }

  return {
    configured: true,
    attempted: rows.length,
    sent,
    removedExpired: expiredIds.length,
  };
}

export async function notifyAllRtPush(
  database: AppDatabase,
  rtUnitId: string,
  payload: PushNotificationPayload,
): Promise<PushDispatchResult> {
  try {
    const rows = await database
      .select({
        id: pushSubscriptions.id,
        endpoint: pushSubscriptions.endpoint,
        p256dh: pushSubscriptions.p256dh,
        auth: pushSubscriptions.auth,
      })
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.rtUnitId, rtUnitId));
    return await dispatchToRows(database, rows, payload);
  } catch {
    return { configured: getWebPushConfig().configured, attempted: 0, sent: 0, removedExpired: 0 };
  }
}

export async function notifyRolesPush(
  database: AppDatabase,
  rtUnitId: string,
  roles: AppRole[],
  payload: PushNotificationPayload,
): Promise<PushDispatchResult> {
  if (roles.length === 0) {
    return { configured: getWebPushConfig().configured, attempted: 0, sent: 0, removedExpired: 0 };
  }
  try {
    const rows = await database
      .select({
        id: pushSubscriptions.id,
        endpoint: pushSubscriptions.endpoint,
        p256dh: pushSubscriptions.p256dh,
        auth: pushSubscriptions.auth,
      })
      .from(pushSubscriptions)
      .where(
        and(
          eq(pushSubscriptions.rtUnitId, rtUnitId),
          inArray(pushSubscriptions.role, roles),
        ),
      );
    return await dispatchToRows(database, rows, payload);
  } catch {
    return { configured: getWebPushConfig().configured, attempted: 0, sent: 0, removedExpired: 0 };
  }
}

export async function notifyHouseholdPush(
  database: AppDatabase,
  rtUnitId: string,
  householdId: string,
  payload: PushNotificationPayload,
): Promise<PushDispatchResult> {
  try {
    const rows = await database
      .select({
        id: pushSubscriptions.id,
        endpoint: pushSubscriptions.endpoint,
        p256dh: pushSubscriptions.p256dh,
        auth: pushSubscriptions.auth,
      })
      .from(pushSubscriptions)
      .where(
        and(
          eq(pushSubscriptions.rtUnitId, rtUnitId),
          eq(pushSubscriptions.householdId, householdId),
        ),
      );
    return await dispatchToRows(database, rows, payload);
  } catch {
    return { configured: getWebPushConfig().configured, attempted: 0, sent: 0, removedExpired: 0 };
  }
}

export async function sendTestPushToAccount(
  database: AppDatabase,
  principal: Principal,
): Promise<PushDispatchResult> {
  const rows = await database
    .select({
      id: pushSubscriptions.id,
      endpoint: pushSubscriptions.endpoint,
      p256dh: pushSubscriptions.p256dh,
      auth: pushSubscriptions.auth,
    })
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.appAccountId, principal.appAccountId));

  return dispatchToRows(database, rows, {
    title: "Portal RT.05 · Notifikasi Aktif",
    body: "Berhasil! Info pengumuman RT, status iuran, dan laporan warga akan langsung masuk ke HP ini.",
    url: "/app",
    tag: "portal-rt05-test",
  });
}
