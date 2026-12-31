import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { AppDatabase } from "@/db/client";
import {
  portalAnnouncements,
  portalContacts,
  portalLinks,
  portalSettings,
  rtUnits,
} from "@/db/schema";
import { appendAuditEvent } from "@/lib/audit/writer";
import { canPerform, type Principal } from "@/lib/auth/permissions";
import { assertActiveChairman } from "@/lib/billing/chairman-fee-rates";
import { jakartaBusinessDate } from "@/lib/officials/lifecycle";
import type {
  PortalAnnouncementCategory,
  PortalAnnouncementDto,
  PortalCctvCamera,
  PortalContactCategory,
  PortalContactDto,
  PortalHubSnapshot,
  PortalLinkCategory,
  PortalLinkDto,
  PortalLinkIconKey,
  PortalLinkOpenMode,
  PortalPublicSnapshot,
  PortalSettingsDto,
} from "@/lib/portal/types";

export class PortalForbiddenError extends Error {}
export class PortalNotFoundError extends Error {}
export class PortalValidationError extends Error {}

export const DEFAULT_PORTAL_TITLE = "Portal RT.05";
export const DEFAULT_PORTAL_SUBTITLE =
  "Cek iuran bulanan, pantau CCTV, dan informasi seputar RT";
const DEFAULT_CCTV_LABEL = "CCTV RT.05";
export const DEFAULT_CCTV_URL = "https://cctv-perumnas2.pages.dev";

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

const optionalSafeUrlSchema = z
  .union([z.string().trim().max(500), z.null(), z.undefined()])
  .transform((value) => {
    const cleaned = value?.trim() ?? "";
    return cleaned.length > 0 ? cleaned : null;
  })
  .refine((value) => value === null || isSafeHttpUrl(value), {
    message: "Alamat tautan harus diawali https:// atau http:// yang valid.",
  });

const requiredSafeUrlSchema = z
  .string()
  .trim()
  .min(8, "Alamat tautan wajib diisi.")
  .max(500, "Alamat tautan terlalu panjang.")
  .refine(isSafeHttpUrl, {
    message: "Alamat tautan harus diawali https:// atau http:// yang valid.",
  });

export const cctvCameraSchema = z
  .object({
    id: z.string().trim().min(1).max(60),
    name: z.string().trim().min(2, "Nama kamera minimal 2 karakter.").max(80),
    location: z.string().trim().min(2, "Lokasi kamera minimal 2 karakter.").max(120),
    url: optionalSafeUrlSchema,
    status: z.enum(["online", "maintenance"]).default("online"),
  })
  .strict();

export const updatePortalSettingsSchema = z
  .object({
    portalTitle: z.string().trim().min(2, "Nama portal minimal 2 karakter.").max(120),
    portalSubtitle: z.string().trim().min(5, "Deskripsi portal minimal 5 karakter.").max(240),
    runningText: z
      .union([z.string().trim().max(300, "Teks berjalan maksimal 300 karakter."), z.null()])
      .optional()
      .transform((value) => {
        const cleaned = value?.trim() ?? "";
        return cleaned.length > 0 ? cleaned : null;
      }),
    runningTextEnabled: z.boolean().default(true),
    cctvUrl: optionalSafeUrlSchema,
    cctvLabel: z.string().trim().min(2, "Label CCTV minimal 2 karakter.").max(120),
    cctvNote: z
      .union([z.string().trim().max(500), z.null(), z.undefined()])
      .transform((value) => {
        const cleaned = value?.trim() ?? "";
        return cleaned.length > 0 ? cleaned : null;
      }),
    cctvEmbedEnabled: z.boolean().default(false),
    cctvCameras: z.array(cctvCameraSchema).max(24).default([]),
  })
  .strict();

export const saveAnnouncementSchema = z
  .object({
    title: z.string().trim().min(3, "Judul pengumuman minimal 3 karakter.").max(160),
    body: z.string().trim().min(5, "Isi pengumuman minimal 5 karakter.").max(4000),
    category: z.enum(["umum", "ronda", "kerja_bakti", "darurat", "keuangan"]).default("umum"),
    isPinned: z.boolean().default(false),
    isPublic: z.boolean().default(true),
    eventDate: z
      .union([z.string().trim().max(40), z.null(), z.undefined()])
      .transform((value) => {
        const cleaned = value?.trim() ?? "";
        return cleaned.length > 0 ? cleaned : null;
      }),
  })
  .strict();

export const saveContactSchema = z
  .object({
    name: z.string().trim().min(2, "Nama kontak minimal 2 karakter.").max(120),
    roleLabel: z.string().trim().min(2, "Jabatan atau peran minimal 2 karakter.").max(120),
    category: z.enum(["pengurus", "keamanan", "darurat", "layanan"]).default("pengurus"),
    phone: z
      .string()
      .trim()
      .min(3, "Nomor telepon minimal 3 digit.")
      .max(40)
      .regex(/^[0-9+\-\s()]+$/, "Nomor telepon hanya boleh berisi angka, spasi, +, -, atau ()."),
    whatsapp: z
      .union([z.string().trim().max(40), z.null(), z.undefined()])
      .transform((value) => {
        const cleaned = value?.trim() ?? "";
        return cleaned.length > 0 ? cleaned : null;
      })
      .refine((value) => value === null || /^[0-9+\-\s()]+$/.test(value), {
        message: "Nomor WhatsApp hanya boleh berisi angka, spasi, +, -, atau ().",
      }),
    notes: z
      .union([z.string().trim().max(240), z.null(), z.undefined()])
      .transform((value) => {
        const cleaned = value?.trim() ?? "";
        return cleaned.length > 0 ? cleaned : null;
      }),
    isPublic: z.boolean().default(true),
    sortOrder: z.number().int().min(0).max(999).default(0),
  })
  .strict();

export const saveLinkSchema = z
  .object({
    title: z.string().trim().min(2, "Judul tautan minimal 2 karakter.").max(120),
    description: z.string().trim().min(4, "Deskripsi tautan minimal 4 karakter.").max(280),
    url: requiredSafeUrlSchema,
    folderName: z
      .union([z.string().trim().max(60, "Nama folder maksimal 60 karakter."), z.null()])
      .optional()
      .transform((value) => {
        const cleaned = value?.trim() ?? "";
        return cleaned.length > 0 ? cleaned : null;
      }),
    category: z.enum(["layanan", "laporan", "keamanan", "komunitas"]).default("layanan"),
    iconKey: z
      .enum(["globe", "file-text", "camera", "calendar", "shield", "folder", "external-link"])
      .default("globe"),
    openMode: z.enum(["new_tab", "embed"]).default("new_tab"),
    isPublic: z.boolean().default(false),
    sortOrder: z.number().int().min(0).max(999).default(0),
  })
  .strict();

function defaultSettings(rtUnitId: string): PortalSettingsDto {
  return {
    rtUnitId,
    portalTitle: DEFAULT_PORTAL_TITLE,
    portalSubtitle: DEFAULT_PORTAL_SUBTITLE,
    runningText: null,
    runningTextEnabled: true,
    cctvUrl: DEFAULT_CCTV_URL,
    cctvLabel: DEFAULT_CCTV_LABEL,
    cctvNote: null,
    cctvEmbedEnabled: false,
    cctvCameras: [],
    updatedAt: null,
  };
}

function mapSettings(rtUnitId: string, row?: typeof portalSettings.$inferSelect): PortalSettingsDto {
  if (!row) return defaultSettings(rtUnitId);
  return {
    rtUnitId: row.rtUnitId,
    portalTitle: row.portalTitle,
    portalSubtitle: row.portalSubtitle,
    runningText: row.runningText ?? null,
    runningTextEnabled: row.runningTextEnabled,
    cctvUrl: row.cctvUrl ?? null,
    cctvLabel: row.cctvLabel,
    cctvNote: row.cctvNote ?? null,
    cctvEmbedEnabled: row.cctvEmbedEnabled,
    cctvCameras: Array.isArray(row.cctvCameras) ? (row.cctvCameras as PortalCctvCamera[]) : [],
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapAnnouncement(row: typeof portalAnnouncements.$inferSelect): PortalAnnouncementDto {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    category: row.category as PortalAnnouncementCategory,
    isPinned: row.isPinned,
    isPublic: row.isPublic,
    eventDate: row.eventDate ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapContact(row: typeof portalContacts.$inferSelect): PortalContactDto {
  return {
    id: row.id,
    name: row.name,
    roleLabel: row.roleLabel,
    category: row.category as PortalContactCategory,
    phone: row.phone,
    whatsapp: row.whatsapp ?? null,
    notes: row.notes ?? null,
    isPublic: row.isPublic,
    sortOrder: row.sortOrder,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapLink(row: typeof portalLinks.$inferSelect): PortalLinkDto {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    url: row.url,
    folderName: row.folderName ?? null,
    category: row.category as PortalLinkCategory,
    iconKey: (row.iconKey as PortalLinkIconKey) ?? "globe",
    openMode: (row.openMode as PortalLinkOpenMode) ?? "new_tab",
    isPublic: row.isPublic,
    sortOrder: row.sortOrder,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function normalizeWhatsAppHref(rawNumber: string): string | null {
  const digits = rawNumber.replace(/\D/g, "");
  if (digits.length < 8) return null;
  if (digits.startsWith("0")) return `https://wa.me/62${digits.slice(1)}`;
  if (digits.startsWith("62")) return `https://wa.me/${digits}`;
  return `https://wa.me/${digits}`;
}

export function normalizeTelHref(rawNumber: string): string | null {
  const cleaned = rawNumber.replace(/[^\d+]/g, "");
  if (cleaned.replace(/\D/g, "").length < 3) return null;
  return `tel:${cleaned}`;
}

export async function resolveDefaultRtUnitId(database: AppDatabase): Promise<string | null> {
  const [unit] = await database
    .select({ id: rtUnits.id })
    .from(rtUnits)
    .orderBy(asc(rtUnits.createdAt))
    .limit(1);
  return unit?.id ?? null;
}

export async function loadPublicPortalSettings(database: AppDatabase, rtUnitId: string) {
  const [row] = await database
    .select()
    .from(portalSettings)
    .where(eq(portalSettings.rtUnitId, rtUnitId))
    .limit(1);
  const settings = mapSettings(rtUnitId, row);
  return {
    portalTitle: settings.portalTitle,
    portalSubtitle: settings.portalSubtitle,
    runningText: settings.runningText,
    runningTextEnabled: settings.runningTextEnabled,
  };
}

export async function loadPublicPortalAnnouncements(
  database: AppDatabase,
  rtUnitId: string,
): Promise<PortalAnnouncementDto[]> {
  const rows = await database
    .select()
    .from(portalAnnouncements)
    .where(and(eq(portalAnnouncements.rtUnitId, rtUnitId), eq(portalAnnouncements.isPublic, true)))
    .orderBy(desc(portalAnnouncements.isPinned), desc(portalAnnouncements.createdAt))
    .limit(6);
  return rows.map(mapAnnouncement);
}

export async function loadPublicPortalContacts(
  database: AppDatabase,
  rtUnitId: string,
): Promise<PortalContactDto[]> {
  const rows = await database
    .select()
    .from(portalContacts)
    .where(and(eq(portalContacts.rtUnitId, rtUnitId), eq(portalContacts.isPublic, true)))
    .orderBy(asc(portalContacts.sortOrder), asc(portalContacts.name))
    .limit(8);
  return rows.map(mapContact);
}

export async function loadPublicPortalLinks(
  database: AppDatabase,
  rtUnitId: string,
): Promise<PortalLinkDto[]> {
  const rows = await database
    .select()
    .from(portalLinks)
    .where(and(eq(portalLinks.rtUnitId, rtUnitId), eq(portalLinks.isPublic, true)))
    .orderBy(asc(portalLinks.sortOrder), asc(portalLinks.title))
    .limit(50);
  return rows.map(mapLink);
}

async function requirePortalManager(database: AppDatabase, principal: Principal): Promise<string> {
  if (
    principal.role !== "rt_chairman" ||
    !principal.rtUnitId ||
    !canPerform(principal, "portal:manage", { rtUnitId: principal.rtUnitId })
  ) {
    throw new PortalForbiddenError("Hanya Ketua RT aktif yang dapat mengelola isi Portal RT.");
  }
  const businessDate = jakartaBusinessDate();
  try {
    await assertActiveChairman(database, principal, businessDate);
  } catch {
    throw new PortalForbiddenError("Jabatan Ketua RT belum aktif untuk mengelola Portal RT.");
  }
  return principal.rtUnitId;
}

export async function getPublicPortalSnapshot(database: AppDatabase): Promise<PortalPublicSnapshot> {
  const rtUnitId = await resolveDefaultRtUnitId(database);
  if (!rtUnitId) {
    return {
      portalTitle: DEFAULT_PORTAL_TITLE,
      portalSubtitle: DEFAULT_PORTAL_SUBTITLE,
      runningText: null,
      runningTextEnabled: true,
      announcements: [],
      contacts: [],
      links: [],
    };
  }

  const [settings, announcements, contacts, links] = await Promise.all([
    loadPublicPortalSettings(database, rtUnitId),
    loadPublicPortalAnnouncements(database, rtUnitId),
    loadPublicPortalContacts(database, rtUnitId),
    loadPublicPortalLinks(database, rtUnitId),
  ]);

  return {
    portalTitle: settings.portalTitle,
    portalSubtitle: settings.portalSubtitle,
    runningText: settings.runningText,
    runningTextEnabled: settings.runningTextEnabled,
    announcements,
    contacts,
    links,
  };
}

export async function getAuthenticatedPortalSnapshot(
  database: AppDatabase,
  principal: Principal,
): Promise<PortalHubSnapshot> {
  const rtUnitId = principal.rtUnitId ?? (await resolveDefaultRtUnitId(database));
  if (!rtUnitId) {
    return {
      settings: defaultSettings("00000000-0000-0000-0000-000000000000"),
      announcements: [],
      contacts: [],
      links: [],
      counts: { announcements: 0, contacts: 0, links: 0, cameras: 0 },
    };
  }

  const [settingsRows, announcementRows, contactRows, linkRows] = await Promise.all([
    database.select().from(portalSettings).where(eq(portalSettings.rtUnitId, rtUnitId)).limit(1),
    database
      .select()
      .from(portalAnnouncements)
      .where(eq(portalAnnouncements.rtUnitId, rtUnitId))
      .orderBy(desc(portalAnnouncements.isPinned), desc(portalAnnouncements.createdAt))
      .limit(50),
    database
      .select()
      .from(portalContacts)
      .where(eq(portalContacts.rtUnitId, rtUnitId))
      .orderBy(asc(portalContacts.sortOrder), asc(portalContacts.name))
      .limit(50),
    database
      .select()
      .from(portalLinks)
      .where(eq(portalLinks.rtUnitId, rtUnitId))
      .orderBy(asc(portalLinks.sortOrder), asc(portalLinks.title))
      .limit(50),
  ]);

  const settings = mapSettings(rtUnitId, settingsRows[0]);
  return {
    settings,
    announcements: announcementRows.map(mapAnnouncement),
    contacts: contactRows.map(mapContact),
    links: linkRows.map(mapLink),
    counts: {
      announcements: announcementRows.length,
      contacts: contactRows.length,
      links: linkRows.length,
      cameras: settings.cctvCameras.length,
    },
  };
}

export async function updatePortalSettings(
  database: AppDatabase,
  principal: Principal,
  rawInput: unknown,
): Promise<PortalSettingsDto> {
  const rtUnitId = await requirePortalManager(database, principal);
  const parsed = updatePortalSettingsSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new PortalValidationError(parsed.error.issues[0]?.message ?? "Pengaturan portal tidak valid.");
  }

  const data = parsed.data;
  const now = new Date();
  const saved = await database.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(portalSettings)
      .where(eq(portalSettings.rtUnitId, rtUnitId))
      .limit(1);

    let row: typeof portalSettings.$inferSelect;
    if (existing) {
      const [updated] = await tx
        .update(portalSettings)
        .set({
          portalTitle: data.portalTitle,
          portalSubtitle: data.portalSubtitle,
          runningText: data.runningText,
          runningTextEnabled: data.runningTextEnabled,
          cctvUrl: data.cctvUrl,
          cctvLabel: data.cctvLabel,
          cctvNote: data.cctvNote,
          cctvEmbedEnabled: data.cctvEmbedEnabled,
          cctvCameras: data.cctvCameras,
          updatedByAccountId: principal.appAccountId,
          updatedAt: now,
        })
        .where(eq(portalSettings.id, existing.id))
        .returning();
      row = updated!;
    } else {
      const [inserted] = await tx
        .insert(portalSettings)
        .values({
          rtUnitId,
          portalTitle: data.portalTitle,
          portalSubtitle: data.portalSubtitle,
          runningText: data.runningText,
          runningTextEnabled: data.runningTextEnabled,
          cctvUrl: data.cctvUrl,
          cctvLabel: data.cctvLabel,
          cctvNote: data.cctvNote,
          cctvEmbedEnabled: data.cctvEmbedEnabled,
          cctvCameras: data.cctvCameras,
          updatedByAccountId: principal.appAccountId,
          updatedAt: now,
        })
        .returning();
      row = inserted!;
    }

    await appendAuditEvent(tx, {
      actorAppAccountId: principal.appAccountId,
      action: "portal.settings_updated",
      entityType: "portal_settings",
      entityId: row.id,
      context: { section: "settings" },
    });

    return row;
  });

  return mapSettings(rtUnitId, saved);
}

export async function createPortalAnnouncement(
  database: AppDatabase,
  principal: Principal,
  rawInput: unknown,
): Promise<PortalAnnouncementDto> {
  const rtUnitId = await requirePortalManager(database, principal);
  const parsed = saveAnnouncementSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new PortalValidationError(parsed.error.issues[0]?.message ?? "Data pengumuman tidak valid.");
  }
  const data = parsed.data;
  const now = new Date();
  const row = await database.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(portalAnnouncements)
      .values({
        rtUnitId,
        title: data.title,
        body: data.body,
        category: data.category,
        isPinned: data.isPinned,
        isPublic: data.isPublic,
        eventDate: data.eventDate,
        createdByAccountId: principal.appAccountId,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    await appendAuditEvent(tx, {
      actorAppAccountId: principal.appAccountId,
      action: "portal.announcement_saved",
      entityType: "portal_announcement",
      entityId: inserted!.id,
      context: { section: "announcement" },
    });
    return inserted!;
  });
  return mapAnnouncement(row);
}

export async function updatePortalAnnouncement(
  database: AppDatabase,
  principal: Principal,
  announcementId: string,
  rawInput: unknown,
): Promise<PortalAnnouncementDto> {
  const rtUnitId = await requirePortalManager(database, principal);
  if (!z.uuid().safeParse(announcementId).success) {
    throw new PortalNotFoundError("Pengumuman tidak ditemukan.");
  }
  const parsed = saveAnnouncementSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new PortalValidationError(parsed.error.issues[0]?.message ?? "Data pengumuman tidak valid.");
  }
  const data = parsed.data;
  const row = await database.transaction(async (tx) => {
    const [updated] = await tx
      .update(portalAnnouncements)
      .set({
        title: data.title,
        body: data.body,
        category: data.category,
        isPinned: data.isPinned,
        isPublic: data.isPublic,
        eventDate: data.eventDate,
        updatedAt: new Date(),
      })
      .where(and(eq(portalAnnouncements.id, announcementId), eq(portalAnnouncements.rtUnitId, rtUnitId)))
      .returning();
    if (!updated) throw new PortalNotFoundError("Pengumuman tidak ditemukan.");
    await appendAuditEvent(tx, {
      actorAppAccountId: principal.appAccountId,
      action: "portal.announcement_saved",
      entityType: "portal_announcement",
      entityId: updated.id,
      context: { section: "announcement" },
    });
    return updated;
  });
  return mapAnnouncement(row);
}

export async function deletePortalAnnouncement(
  database: AppDatabase,
  principal: Principal,
  announcementId: string,
): Promise<void> {
  const rtUnitId = await requirePortalManager(database, principal);
  if (!z.uuid().safeParse(announcementId).success) {
    throw new PortalNotFoundError("Pengumuman tidak ditemukan.");
  }
  await database.transaction(async (tx) => {
    const [deleted] = await tx
      .delete(portalAnnouncements)
      .where(and(eq(portalAnnouncements.id, announcementId), eq(portalAnnouncements.rtUnitId, rtUnitId)))
      .returning({ id: portalAnnouncements.id });
    if (!deleted) throw new PortalNotFoundError("Pengumuman tidak ditemukan.");
    await appendAuditEvent(tx, {
      actorAppAccountId: principal.appAccountId,
      action: "portal.announcement_deleted",
      entityType: "portal_announcement",
      entityId: deleted.id,
      context: { section: "announcement" },
    });
  });
}

export async function createPortalContact(
  database: AppDatabase,
  principal: Principal,
  rawInput: unknown,
): Promise<PortalContactDto> {
  const rtUnitId = await requirePortalManager(database, principal);
  const parsed = saveContactSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new PortalValidationError(parsed.error.issues[0]?.message ?? "Data kontak tidak valid.");
  }
  const data = parsed.data;
  const now = new Date();
  const row = await database.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(portalContacts)
      .values({
        rtUnitId,
        name: data.name,
        roleLabel: data.roleLabel,
        category: data.category,
        phone: data.phone,
        whatsapp: data.whatsapp,
        notes: data.notes,
        isPublic: data.isPublic,
        sortOrder: data.sortOrder,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    await appendAuditEvent(tx, {
      actorAppAccountId: principal.appAccountId,
      action: "portal.contact_saved",
      entityType: "portal_contact",
      entityId: inserted!.id,
      context: { section: "contact" },
    });
    return inserted!;
  });
  return mapContact(row);
}

export async function updatePortalContact(
  database: AppDatabase,
  principal: Principal,
  contactId: string,
  rawInput: unknown,
): Promise<PortalContactDto> {
  const rtUnitId = await requirePortalManager(database, principal);
  if (!z.uuid().safeParse(contactId).success) {
    throw new PortalNotFoundError("Kontak tidak ditemukan.");
  }
  const parsed = saveContactSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new PortalValidationError(parsed.error.issues[0]?.message ?? "Data kontak tidak valid.");
  }
  const data = parsed.data;
  const row = await database.transaction(async (tx) => {
    const [updated] = await tx
      .update(portalContacts)
      .set({
        name: data.name,
        roleLabel: data.roleLabel,
        category: data.category,
        phone: data.phone,
        whatsapp: data.whatsapp,
        notes: data.notes,
        isPublic: data.isPublic,
        sortOrder: data.sortOrder,
        updatedAt: new Date(),
      })
      .where(and(eq(portalContacts.id, contactId), eq(portalContacts.rtUnitId, rtUnitId)))
      .returning();
    if (!updated) throw new PortalNotFoundError("Kontak tidak ditemukan.");
    await appendAuditEvent(tx, {
      actorAppAccountId: principal.appAccountId,
      action: "portal.contact_saved",
      entityType: "portal_contact",
      entityId: updated.id,
      context: { section: "contact" },
    });
    return updated;
  });
  return mapContact(row);
}

export async function deletePortalContact(
  database: AppDatabase,
  principal: Principal,
  contactId: string,
): Promise<void> {
  const rtUnitId = await requirePortalManager(database, principal);
  if (!z.uuid().safeParse(contactId).success) {
    throw new PortalNotFoundError("Kontak tidak ditemukan.");
  }
  await database.transaction(async (tx) => {
    const [deleted] = await tx
      .delete(portalContacts)
      .where(and(eq(portalContacts.id, contactId), eq(portalContacts.rtUnitId, rtUnitId)))
      .returning({ id: portalContacts.id });
    if (!deleted) throw new PortalNotFoundError("Kontak tidak ditemukan.");
    await appendAuditEvent(tx, {
      actorAppAccountId: principal.appAccountId,
      action: "portal.contact_deleted",
      entityType: "portal_contact",
      entityId: deleted.id,
      context: { section: "contact" },
    });
  });
}

export async function createPortalLink(
  database: AppDatabase,
  principal: Principal,
  rawInput: unknown,
): Promise<PortalLinkDto> {
  const rtUnitId = await requirePortalManager(database, principal);
  const parsed = saveLinkSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new PortalValidationError(parsed.error.issues[0]?.message ?? "Data tautan tidak valid.");
  }
  const data = parsed.data;
  const now = new Date();
  const row = await database.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(portalLinks)
      .values({
        rtUnitId,
        title: data.title,
        description: data.description,
        url: data.url,
        folderName: data.folderName,
        category: data.category,
        iconKey: data.iconKey,
        openMode: data.openMode,
        isPublic: data.isPublic,
        sortOrder: data.sortOrder,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    await appendAuditEvent(tx, {
      actorAppAccountId: principal.appAccountId,
      action: "portal.link_saved",
      entityType: "portal_link",
      entityId: inserted!.id,
      context: { section: "link" },
    });
    return inserted!;
  });
  return mapLink(row);
}

export async function updatePortalLink(
  database: AppDatabase,
  principal: Principal,
  linkId: string,
  rawInput: unknown,
): Promise<PortalLinkDto> {
  const rtUnitId = await requirePortalManager(database, principal);
  if (!z.uuid().safeParse(linkId).success) {
    throw new PortalNotFoundError("Tautan tidak ditemukan.");
  }
  const parsed = saveLinkSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new PortalValidationError(parsed.error.issues[0]?.message ?? "Data tautan tidak valid.");
  }
  const data = parsed.data;
  const row = await database.transaction(async (tx) => {
    const [updated] = await tx
      .update(portalLinks)
      .set({
        title: data.title,
        description: data.description,
        url: data.url,
        folderName: data.folderName,
        category: data.category,
        iconKey: data.iconKey,
        openMode: data.openMode,
        isPublic: data.isPublic,
        sortOrder: data.sortOrder,
        updatedAt: new Date(),
      })
      .where(and(eq(portalLinks.id, linkId), eq(portalLinks.rtUnitId, rtUnitId)))
      .returning();
    if (!updated) throw new PortalNotFoundError("Tautan tidak ditemukan.");
    await appendAuditEvent(tx, {
      actorAppAccountId: principal.appAccountId,
      action: "portal.link_saved",
      entityType: "portal_link",
      entityId: updated.id,
      context: { section: "link" },
    });
    return updated;
  });
  return mapLink(row);
}

export async function deletePortalLink(
  database: AppDatabase,
  principal: Principal,
  linkId: string,
): Promise<void> {
  const rtUnitId = await requirePortalManager(database, principal);
  if (!z.uuid().safeParse(linkId).success) {
    throw new PortalNotFoundError("Tautan tidak ditemukan.");
  }
  await database.transaction(async (tx) => {
    const [deleted] = await tx
      .delete(portalLinks)
      .where(and(eq(portalLinks.id, linkId), eq(portalLinks.rtUnitId, rtUnitId)))
      .returning({ id: portalLinks.id });
    if (!deleted) throw new PortalNotFoundError("Tautan tidak ditemukan.");
    await appendAuditEvent(tx, {
      actorAppAccountId: principal.appAccountId,
      action: "portal.link_deleted",
      entityType: "portal_link",
      entityId: deleted.id,
      context: { section: "link" },
    });
  });
}
