import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import type { AppDatabase } from "@/db/client";
import {
  houses,
  households,
  rtUnits,
  umkmProducts,
  umkmShops,
} from "@/db/schema";
import { appendAuditEvent } from "@/lib/audit/writer";
import { canPerform, type Principal } from "@/lib/auth/permissions";
import { assertActiveChairman } from "@/lib/billing/chairman-fee-rates";
import { jakartaBusinessDate } from "@/lib/officials/lifecycle";
import type {
  UmkmCategory,
  UmkmProductDto,
  UmkmShopDetailDto,
  UmkmShopDto,
} from "@/lib/umkm/types";

export class UmkmForbiddenError extends Error {}
export class UmkmNotFoundError extends Error {}
export class UmkmValidationError extends Error {}

const MAX_IMAGE_DATA_URL_LENGTH = 160_000;
const SAFE_IMAGE_DATA_URL_PATTERN = /^data:image\/(?:webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/;

export const upsertUmkmShopSchema = z
  .object({
    name: z.string().trim().min(2, "Nama lapak minimal 2 karakter.").max(100),
    category: z.enum(["makanan", "sembako", "jasa", "kerajinan", "lainnya"]).default("makanan"),
    description: z.string().trim().min(5, "Deskripsi lapak minimal 5 karakter.").max(500),
    whatsapp: z
      .string()
      .trim()
      .min(8, "Nomor WhatsApp minimal 8 digit.")
      .max(40)
      .regex(/^[0-9+\-\s()]+$/, "Nomor WhatsApp hanya boleh berisi angka, spasi, +, -, atau ()."),
    openHours: z
      .union([z.string().trim().max(120), z.null()])
      .optional()
      .transform((v) => {
        const cleaned = v?.trim() ?? "";
        return cleaned.length > 0 ? cleaned : null;
      }),
    isOpen: z.boolean().default(true),
  })
  .strict();

export const saveUmkmProductSchema = z
  .object({
    name: z.string().trim().min(2, "Nama produk minimal 2 karakter.").max(120),
    description: z
      .union([z.string().trim().max(400), z.null()])
      .optional()
      .transform((v) => {
        const cleaned = v?.trim() ?? "";
        return cleaned.length > 0 ? cleaned : null;
      }),
    price: z.number().int("Harga harus bilangan bulat Rupiah.").min(0, "Harga tidak boleh negatif.").max(100_000_000),
    unitLabel: z
      .union([z.string().trim().max(40), z.null()])
      .optional()
      .transform((v) => {
        const cleaned = v?.trim() ?? "";
        return cleaned.length > 0 ? cleaned : null;
      }),
    imageDataUrl: z
      .union([z.string().trim(), z.null()])
      .optional()
      .transform((v) => {
        const cleaned = v?.trim() ?? "";
        return cleaned.length > 0 ? cleaned : null;
      })
      .refine(
        (v) => v === null || (v.length <= MAX_IMAGE_DATA_URL_LENGTH && SAFE_IMAGE_DATA_URL_PATTERN.test(v)),
        {
          message: "Format foto tidak didukung atau ukuran terlalu besar (maksimal ~120 KB setelah kompresi).",
        },
      ),
    isAvailable: z.boolean().default(true),
    sortOrder: z.number().int().min(0).max(999).default(0),
  })
  .strict();

export const moderateUmkmShopSchema = z
  .object({
    isHiddenByChairman: z.boolean(),
  })
  .strict();

function slugifyShopName(name: string, houseNumber: string): string {
  const base = `${name}-${houseNumber}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72);
  return base || `lapak-${Date.now().toString(36)}`;
}

function mapProduct(row: typeof umkmProducts.$inferSelect): UmkmProductDto {
  return {
    id: row.id,
    shopId: row.shopId,
    name: row.name,
    description: row.description ?? null,
    price: row.price,
    unitLabel: row.unitLabel ?? null,
    imageDataUrl: row.imageDataUrl ?? null,
    isAvailable: row.isAvailable,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapShopSummary(
  row: typeof umkmShops.$inferSelect,
  products: UmkmProductDto[],
): UmkmShopDto {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    category: row.category as UmkmCategory,
    description: row.description,
    whatsapp: row.whatsapp,
    openHours: row.openHours ?? null,
    houseLabel: row.houseLabel,
    isOpen: row.isOpen,
    isHiddenByChairman: row.isHiddenByChairman,
    productCount: products.length,
    previewProducts: products.slice(0, 4),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapShopDetail(
  row: typeof umkmShops.$inferSelect,
  products: UmkmProductDto[],
): UmkmShopDetailDto {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    category: row.category as UmkmCategory,
    description: row.description,
    whatsapp: row.whatsapp,
    openHours: row.openHours ?? null,
    houseLabel: row.houseLabel,
    isOpen: row.isOpen,
    isHiddenByChairman: row.isHiddenByChairman,
    productCount: products.length,
    products,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function resolveDefaultRtUnitId(database: AppDatabase): Promise<string | null> {
  const [unit] = await database
    .select({ id: rtUnits.id })
    .from(rtUnits)
    .orderBy(asc(rtUnits.createdAt))
    .limit(1);
  return unit?.id ?? null;
}

async function requireResidentHousehold(database: AppDatabase, principal: Principal) {
  if (principal.role !== "resident" || !principal.rtUnitId || !principal.householdId) {
    throw new UmkmForbiddenError("Hanya akun warga aktif yang dapat membuka dan mengelola lapak UMKM.");
  }
  const [row] = await database
    .select({
      householdId: households.id,
      rtUnitId: households.rtUnitId,
      houseNumber: houses.number,
    })
    .from(households)
    .innerJoin(houses, and(eq(houses.id, households.houseId), eq(houses.rtUnitId, households.rtUnitId)))
    .where(
      and(
        eq(households.id, principal.householdId),
        eq(households.rtUnitId, principal.rtUnitId),
        eq(households.status, "active"),
      ),
    )
    .limit(1);
  if (!row) {
    throw new UmkmForbiddenError("Akun rumah tangga belum aktif untuk mengelola lapak UMKM.");
  }
  return row;
}

async function requireChairmanForModeration(database: AppDatabase, principal: Principal) {
  if (
    principal.role !== "rt_chairman" ||
    !principal.rtUnitId ||
    !canPerform(principal, "portal:manage", { rtUnitId: principal.rtUnitId })
  ) {
    throw new UmkmForbiddenError("Hanya Ketua RT aktif yang dapat mengatur moderasi lapak UMKM.");
  }
  try {
    await assertActiveChairman(database, principal, jakartaBusinessDate());
  } catch {
    throw new UmkmForbiddenError("Jabatan Ketua RT belum aktif.");
  }
  return principal.rtUnitId;
}

export async function listPublicUmkmShops(database: AppDatabase): Promise<UmkmShopDto[]> {
  const rtUnitId = await resolveDefaultRtUnitId(database);
  if (!rtUnitId) return [];

  const shops = await database
    .select()
    .from(umkmShops)
    .where(and(eq(umkmShops.rtUnitId, rtUnitId), eq(umkmShops.isHiddenByChairman, false)))
    .orderBy(desc(umkmShops.isOpen), desc(umkmShops.updatedAt))
    .limit(100);

  if (shops.length === 0) return [];

  const shopIds = shops.map((s) => s.id);
  const products = await database
    .select()
    .from(umkmProducts)
    .where(inArray(umkmProducts.shopId, shopIds))
    .orderBy(desc(umkmProducts.isAvailable), asc(umkmProducts.sortOrder), desc(umkmProducts.createdAt));

  const productsByShop = new Map<string, UmkmProductDto[]>();
  for (const prod of products) {
    const list = productsByShop.get(prod.shopId) ?? [];
    list.push(mapProduct(prod));
    productsByShop.set(prod.shopId, list);
  }

  return shops.map((shop) => mapShopSummary(shop, productsByShop.get(shop.id) ?? []));
}

export async function getPublicUmkmShopBySlug(
  database: AppDatabase,
  slug: string,
): Promise<UmkmShopDetailDto | null> {
  const cleanedSlug = slug.trim().toLowerCase();
  if (!cleanedSlug || cleanedSlug.length > 100) return null;
  const rtUnitId = await resolveDefaultRtUnitId(database);
  if (!rtUnitId) return null;

  const [shop] = await database
    .select()
    .from(umkmShops)
    .where(
      and(
        eq(umkmShops.rtUnitId, rtUnitId),
        eq(umkmShops.slug, cleanedSlug),
        eq(umkmShops.isHiddenByChairman, false),
      ),
    )
    .limit(1);

  if (!shop) return null;

  const products = await database
    .select()
    .from(umkmProducts)
    .where(eq(umkmProducts.shopId, shop.id))
    .orderBy(desc(umkmProducts.isAvailable), asc(umkmProducts.sortOrder), desc(umkmProducts.createdAt));

  return mapShopDetail(shop, products.map(mapProduct));
}

export async function getResidentUmkmShop(
  database: AppDatabase,
  principal: Principal,
): Promise<{ shop: UmkmShopDetailDto | null; houseLabel: string }> {
  const residence = await requireResidentHousehold(database, principal);
  const [shop] = await database
    .select()
    .from(umkmShops)
    .where(and(eq(umkmShops.rtUnitId, residence.rtUnitId), eq(umkmShops.householdId, residence.householdId)))
    .limit(1);

  if (!shop) {
    return { shop: null, houseLabel: `Rumah ${residence.houseNumber}` };
  }

  const products = await database
    .select()
    .from(umkmProducts)
    .where(eq(umkmProducts.shopId, shop.id))
    .orderBy(asc(umkmProducts.sortOrder), desc(umkmProducts.createdAt));

  return {
    shop: mapShopDetail(shop, products.map(mapProduct)),
    houseLabel: shop.houseLabel,
  };
}

export async function upsertResidentUmkmShop(
  database: AppDatabase,
  principal: Principal,
  rawInput: unknown,
): Promise<UmkmShopDetailDto> {
  const residence = await requireResidentHousehold(database, principal);
  const parsed = upsertUmkmShopSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new UmkmValidationError(parsed.error.issues[0]?.message ?? "Data lapak tidak valid.");
  }
  const data = parsed.data;
  const now = new Date();
  const houseLabel = `Rumah ${residence.houseNumber}`;

  const saved = await database.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(umkmShops)
      .where(and(eq(umkmShops.rtUnitId, residence.rtUnitId), eq(umkmShops.householdId, residence.householdId)))
      .limit(1);

    if (existing) {
      const [updated] = await tx
        .update(umkmShops)
        .set({
          name: data.name,
          category: data.category,
          description: data.description,
          whatsapp: data.whatsapp,
          openHours: data.openHours,
          houseLabel,
          isOpen: data.isOpen,
          ownerAccountId: principal.appAccountId,
          updatedAt: now,
        })
        .where(eq(umkmShops.id, existing.id))
        .returning();
      return updated!;
    }

    let slug = slugifyShopName(data.name, residence.houseNumber);
    const [collision] = await tx
      .select({ id: umkmShops.id })
      .from(umkmShops)
      .where(and(eq(umkmShops.rtUnitId, residence.rtUnitId), eq(umkmShops.slug, slug)))
      .limit(1);
    if (collision) {
      slug = `${slug.slice(0, 62)}-${Date.now().toString(36).slice(-5)}`;
    }

    const [inserted] = await tx
      .insert(umkmShops)
      .values({
        rtUnitId: residence.rtUnitId,
        householdId: residence.householdId,
        ownerAccountId: principal.appAccountId,
        slug,
        name: data.name,
        category: data.category,
        description: data.description,
        whatsapp: data.whatsapp,
        openHours: data.openHours,
        houseLabel,
        isOpen: data.isOpen,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    return inserted!;
  });

  const products = await database
    .select()
    .from(umkmProducts)
    .where(eq(umkmProducts.shopId, saved.id))
    .orderBy(asc(umkmProducts.sortOrder), desc(umkmProducts.createdAt));

  return mapShopDetail(saved, products.map(mapProduct));
}

export async function createResidentUmkmProduct(
  database: AppDatabase,
  principal: Principal,
  rawInput: unknown,
): Promise<UmkmProductDto> {
  const residence = await requireResidentHousehold(database, principal);
  const parsed = saveUmkmProductSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new UmkmValidationError(parsed.error.issues[0]?.message ?? "Data produk tidak valid.");
  }

  const [shop] = await database
    .select({ id: umkmShops.id })
    .from(umkmShops)
    .where(and(eq(umkmShops.rtUnitId, residence.rtUnitId), eq(umkmShops.householdId, residence.householdId)))
    .limit(1);
  if (!shop) {
    throw new UmkmValidationError("Buat profil lapak dulu sebelum menambahkan produk.");
  }

  const existingCountRows = await database
    .select({ id: umkmProducts.id })
    .from(umkmProducts)
    .where(eq(umkmProducts.shopId, shop.id));
  if (existingCountRows.length >= 40) {
    throw new UmkmValidationError("Maksimal 40 produk per lapak warga.");
  }

  const data = parsed.data;
  const now = new Date();
  const [inserted] = await database
    .insert(umkmProducts)
    .values({
      shopId: shop.id,
      rtUnitId: residence.rtUnitId,
      name: data.name,
      description: data.description,
      price: data.price,
      unitLabel: data.unitLabel,
      imageDataUrl: data.imageDataUrl,
      isAvailable: data.isAvailable,
      sortOrder: data.sortOrder,
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  await database
    .update(umkmShops)
    .set({ updatedAt: now })
    .where(eq(umkmShops.id, shop.id));

  return mapProduct(inserted!);
}

export async function updateResidentUmkmProduct(
  database: AppDatabase,
  principal: Principal,
  productId: string,
  rawInput: unknown,
): Promise<UmkmProductDto> {
  const residence = await requireResidentHousehold(database, principal);
  if (!z.uuid().safeParse(productId).success) {
    throw new UmkmNotFoundError("Produk tidak ditemukan.");
  }
  const parsed = saveUmkmProductSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new UmkmValidationError(parsed.error.issues[0]?.message ?? "Data produk tidak valid.");
  }

  const [shop] = await database
    .select({ id: umkmShops.id })
    .from(umkmShops)
    .where(and(eq(umkmShops.rtUnitId, residence.rtUnitId), eq(umkmShops.householdId, residence.householdId)))
    .limit(1);
  if (!shop) {
    throw new UmkmNotFoundError("Lapak tidak ditemukan.");
  }

  const data = parsed.data;
  const now = new Date();
  const [updated] = await database
    .update(umkmProducts)
    .set({
      name: data.name,
      description: data.description,
      price: data.price,
      unitLabel: data.unitLabel,
      imageDataUrl: data.imageDataUrl,
      isAvailable: data.isAvailable,
      sortOrder: data.sortOrder,
      updatedAt: now,
    })
    .where(and(eq(umkmProducts.id, productId), eq(umkmProducts.shopId, shop.id)))
    .returning();

  if (!updated) throw new UmkmNotFoundError("Produk tidak ditemukan di lapak kamu.");

  await database
    .update(umkmShops)
    .set({ updatedAt: now })
    .where(eq(umkmShops.id, shop.id));

  return mapProduct(updated);
}

export async function deleteResidentUmkmProduct(
  database: AppDatabase,
  principal: Principal,
  productId: string,
): Promise<void> {
  const residence = await requireResidentHousehold(database, principal);
  if (!z.uuid().safeParse(productId).success) {
    throw new UmkmNotFoundError("Produk tidak ditemukan.");
  }

  const [shop] = await database
    .select({ id: umkmShops.id })
    .from(umkmShops)
    .where(and(eq(umkmShops.rtUnitId, residence.rtUnitId), eq(umkmShops.householdId, residence.householdId)))
    .limit(1);
  if (!shop) {
    throw new UmkmNotFoundError("Lapak tidak ditemukan.");
  }

  const [deleted] = await database
    .delete(umkmProducts)
    .where(and(eq(umkmProducts.id, productId), eq(umkmProducts.shopId, shop.id)))
    .returning({ id: umkmProducts.id });

  if (!deleted) throw new UmkmNotFoundError("Produk tidak ditemukan di lapak kamu.");
}

export async function listChairmanUmkmShops(
  database: AppDatabase,
  principal: Principal,
): Promise<UmkmShopDto[]> {
  const rtUnitId = await requireChairmanForModeration(database, principal);
  const shops = await database
    .select()
    .from(umkmShops)
    .where(eq(umkmShops.rtUnitId, rtUnitId))
    .orderBy(asc(umkmShops.isHiddenByChairman), desc(umkmShops.updatedAt))
    .limit(100);

  if (shops.length === 0) return [];
  const shopIds = shops.map((s) => s.id);
  const products = await database
    .select()
    .from(umkmProducts)
    .where(inArray(umkmProducts.shopId, shopIds))
    .orderBy(asc(umkmProducts.sortOrder), desc(umkmProducts.createdAt));

  const productsByShop = new Map<string, UmkmProductDto[]>();
  for (const prod of products) {
    const list = productsByShop.get(prod.shopId) ?? [];
    list.push(mapProduct(prod));
    productsByShop.set(prod.shopId, list);
  }

  return shops.map((shop) => mapShopSummary(shop, productsByShop.get(shop.id) ?? []));
}

export async function moderateUmkmShop(
  database: AppDatabase,
  principal: Principal,
  shopId: string,
  rawInput: unknown,
): Promise<UmkmShopDto> {
  const rtUnitId = await requireChairmanForModeration(database, principal);
  if (!z.uuid().safeParse(shopId).success) {
    throw new UmkmNotFoundError("Lapak tidak ditemukan.");
  }
  const parsed = moderateUmkmShopSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new UmkmValidationError("Status moderasi lapak tidak valid.");
  }

  const updated = await database.transaction(async (tx) => {
    const [row] = await tx
      .update(umkmShops)
      .set({
        isHiddenByChairman: parsed.data.isHiddenByChairman,
        updatedAt: new Date(),
      })
      .where(and(eq(umkmShops.id, shopId), eq(umkmShops.rtUnitId, rtUnitId)))
      .returning();
    if (!row) throw new UmkmNotFoundError("Lapak tidak ditemukan.");

    await appendAuditEvent(tx, {
      actorAppAccountId: principal.appAccountId,
      action: "umkm.shop_moderated",
      entityType: "umkm_shop",
      entityId: row.id,
      context: { section: "umkm" },
    });
    return row;
  });

  const products = await database
    .select()
    .from(umkmProducts)
    .where(eq(umkmProducts.shopId, updated.id))
    .orderBy(asc(umkmProducts.sortOrder), desc(umkmProducts.createdAt));

  return mapShopSummary(updated, products.map(mapProduct));
}
