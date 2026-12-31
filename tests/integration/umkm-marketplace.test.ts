import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { AppDatabase } from "../../src/db/client";
import { appAccounts, auditEvents } from "../../src/db/schema";
import type { Principal } from "../../src/lib/auth/permissions";
import {
  createResidentUmkmProduct,
  deleteResidentUmkmProduct,
  getPublicUmkmShopBySlug,
  getResidentUmkmShop,
  listChairmanUmkmShops,
  listPublicUmkmShops,
  moderateUmkmShop,
  UmkmForbiddenError,
  UmkmNotFoundError,
  UmkmValidationError,
  updateResidentUmkmProduct,
  upsertResidentUmkmShop,
} from "../../src/lib/umkm/service";
import {
  createAuthUser,
  createHousehold,
  createRt,
  createTestDatabase,
  ensureTestChairman,
} from "../helpers/database";

const TINY_WEBP_DATA_URL = "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=";

describe("UMKM Warga Marketplace domain, ownership & moderation", () => {
  let testDatabase: Awaited<ReturnType<typeof createTestDatabase>>;

  beforeAll(async () => {
    testDatabase = await createTestDatabase();
  });

  afterAll(async () => {
    if (testDatabase) await testDatabase.close();
  });

  it("starts empty (fresh start), manages resident shop & products with safe image validation, enforces cross-resident isolation & RBAC, and audits chairman moderation", async () => {
    const { db } = testDatabase;
    const appDb = db as unknown as AppDatabase;

    const rtUnitId = await createRt(db);
    const chairmanAccountId = await ensureTestChairman(db, rtUnitId);
    const [chairAccount] = await db
      .select({ authUserId: appAccounts.authUserId, personId: appAccounts.personId })
      .from(appAccounts)
      .where(eq(appAccounts.id, chairmanAccountId))
      .limit(1);

    const chairman: Principal = {
      authUserId: chairAccount!.authUserId,
      appAccountId: chairmanAccountId,
      role: "rt_chairman",
      rtUnitId,
      householdId: null,
      personId: chairAccount!.personId,
    };

    const residentAHousehold = await createHousehold(db, rtUnitId, { number: "A-12" });
    const residentAUser = await createAuthUser(db, "Ibu Sari A-12");
    const [residentAAccount] = await db
      .insert(appAccounts)
      .values({
        rtUnitId,
        authUserId: residentAUser.id,
        accountType: "resident",
        loginIdentifier: `res-a-${randomUUID().slice(0, 8)}`,
        personId: residentAHousehold.personId,
        householdId: residentAHousehold.householdId,
      })
      .returning({ id: appAccounts.id });

    const residentA: Principal = {
      authUserId: residentAUser.id,
      appAccountId: residentAAccount!.id,
      role: "resident",
      rtUnitId,
      householdId: residentAHousehold.householdId,
      personId: residentAHousehold.personId,
    };

    const residentBHousehold = await createHousehold(db, rtUnitId, { number: "B-07" });
    const residentBUser = await createAuthUser(db, "Pak Budi B-07");
    const [residentBAccount] = await db
      .insert(appAccounts)
      .values({
        rtUnitId,
        authUserId: residentBUser.id,
        accountType: "resident",
        loginIdentifier: `res-b-${randomUUID().slice(0, 8)}`,
        personId: residentBHousehold.personId,
        householdId: residentBHousehold.householdId,
      })
      .returning({ id: appAccounts.id });

    const residentB: Principal = {
      authUserId: residentBUser.id,
      appAccountId: residentBAccount!.id,
      role: "resident",
      rtUnitId,
      householdId: residentBHousehold.householdId,
      personId: residentBHousehold.personId,
    };

    const treasurer: Principal = {
      authUserId: "treasurer-auth-umkm",
      appAccountId: randomUUID(),
      role: "treasurer",
      rtUnitId,
      householdId: null,
      personId: residentAHousehold.personId,
    };

    // 1. Fresh-start empty public UMKM list & empty own shop.
    expect(await listPublicUmkmShops(appDb)).toEqual([]);
    expect(await getPublicUmkmShopBySlug(appDb, "warung-tidak-ada")).toBeNull();
    expect(await getResidentUmkmShop(appDb, residentA)).toEqual({
      shop: null,
      houseLabel: "Rumah A-12",
    });

    // 2. Non-resident roles (treasurer & rt_chairman) CANNOT create a resident shop.
    await expect(
      upsertResidentUmkmShop(appDb, treasurer, {
        name: "Lapak Bendahara",
        category: "sembako",
        description: "Percobaan lapak oleh bendahara.",
        whatsapp: "081234567890",
        openHours: "08.00 - 17.00",
        isOpen: true,
      }),
    ).rejects.toThrow(UmkmForbiddenError);

    await expect(
      upsertResidentUmkmShop(appDb, chairman, {
        name: "Lapak Ketua",
        category: "jasa",
        description: "Percobaan lapak oleh ketua RT.",
        whatsapp: "081234567891",
        openHours: null,
        isOpen: true,
      }),
    ).rejects.toThrow(UmkmForbiddenError);

    // 3. Resident A creates and updates own shop.
    const createdShop = await upsertResidentUmkmShop(appDb, residentA, {
      name: "Dapur Bu Sari",
      category: "makanan",
      description: "Lauk rumahan, kue basah, dan sambal segar setiap pagi.",
      whatsapp: "0812-3456-7890",
      openHours: "06.00 - 14.00 WIB",
      isOpen: true,
    });
    expect(createdShop).toMatchObject({
      name: "Dapur Bu Sari",
      category: "makanan",
      houseLabel: "Rumah A-12",
      isOpen: true,
      isHiddenByChairman: false,
      productCount: 0,
      products: [],
    });
    expect(createdShop.slug).toBe("dapur-bu-sari-a-12");

    const updatedShop = await upsertResidentUmkmShop(appDb, residentA, {
      name: "Dapur Bu Sari RT.05",
      category: "makanan",
      description: "Lauk rumahan, nasi uduk, dan kue basah pesanan warga RT.05.",
      whatsapp: "+62 812-3456-7890",
      openHours: "06.00 - 16.00 WIB",
      isOpen: true,
    });
    expect(updatedShop.id).toBe(createdShop.id);
    expect(updatedShop.name).toBe("Dapur Bu Sari RT.05");
    expect(updatedShop.openHours).toBe("06.00 - 16.00 WIB");

    // 4. Resident A adds product with valid tiny WebP data URL, updates it, adds another, and deletes one.
    const product1 = await createResidentUmkmProduct(appDb, residentA, {
      name: "Nasi Uduk Komplit",
      description: "Dengan telur balado, tempe orek, dan sambal kacang.",
      price: 15000,
      unitLabel: "porsi",
      imageDataUrl: TINY_WEBP_DATA_URL,
      isAvailable: true,
      sortOrder: 1,
    });
    expect(product1).toMatchObject({
      shopId: createdShop.id,
      name: "Nasi Uduk Komplit",
      price: 15000,
      unitLabel: "porsi",
      imageDataUrl: TINY_WEBP_DATA_URL,
      isAvailable: true,
    });

    const product2 = await createResidentUmkmProduct(appDb, residentA, {
      name: "Risoles Mayo",
      description: "Isi smoked beef dan telur rebus.",
      price: 4000,
      unitLabel: "pcs",
      imageDataUrl: null,
      isAvailable: true,
      sortOrder: 2,
    });

    const updatedProduct1 = await updateResidentUmkmProduct(appDb, residentA, product1.id, {
      name: "Nasi Uduk Spesial",
      description: "Porsi ekstra dengan ayam suwir.",
      price: 18000,
      unitLabel: "porsi",
      imageDataUrl: TINY_WEBP_DATA_URL,
      isAvailable: true,
      sortOrder: 0,
    });
    expect(updatedProduct1.name).toBe("Nasi Uduk Spesial");
    expect(updatedProduct1.price).toBe(18000);

    // 5. Invalid imageDataUrl values are rejected with UmkmValidationError.
    await expect(
      createResidentUmkmProduct(appDb, residentA, {
        name: "Produk JS",
        description: null,
        price: 10000,
        unitLabel: null,
        imageDataUrl: "javascript:alert(1)",
        isAvailable: true,
        sortOrder: 3,
      }),
    ).rejects.toThrow(UmkmValidationError);

    await expect(
      createResidentUmkmProduct(appDb, residentA, {
        name: "Produk HTML",
        description: null,
        price: 10000,
        unitLabel: null,
        imageDataUrl: "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
        isAvailable: true,
        sortOrder: 3,
      }),
    ).rejects.toThrow(UmkmValidationError);

    await expect(
      createResidentUmkmProduct(appDb, residentA, {
        name: "Produk Terlalu Besar",
        description: null,
        price: 10000,
        unitLabel: null,
        imageDataUrl: `data:image/webp;base64,${"A".repeat(160_001)}`,
        isAvailable: true,
        sortOrder: 3,
      }),
    ).rejects.toThrow(UmkmValidationError);

    // 6. Resident B CANNOT update or delete Resident A's product (both before and after owning a shop).
    await expect(
      updateResidentUmkmProduct(appDb, residentB, product1.id, {
        name: "Bajak Produk",
        description: null,
        price: 1000,
        unitLabel: null,
        imageDataUrl: null,
        isAvailable: true,
        sortOrder: 0,
      }),
    ).rejects.toThrow(UmkmNotFoundError);

    await expect(deleteResidentUmkmProduct(appDb, residentB, product1.id)).rejects.toThrow(
      UmkmNotFoundError,
    );

    await upsertResidentUmkmShop(appDb, residentB, {
      name: "Servis AC Pak Budi",
      category: "jasa",
      description: "Cuci AC, isi freon, dan perbaikan ringan sekitar RT.05.",
      whatsapp: "081398765432",
      openHours: "08.00 - 18.00 WIB",
      isOpen: true,
    });

    await expect(
      updateResidentUmkmProduct(appDb, residentB, product1.id, {
        name: "Bajak Produk Setelah Punya Lapak",
        description: null,
        price: 1000,
        unitLabel: null,
        imageDataUrl: null,
        isAvailable: true,
        sortOrder: 0,
      }),
    ).rejects.toThrow(UmkmNotFoundError);

    await expect(deleteResidentUmkmProduct(appDb, residentB, product1.id)).rejects.toThrow(
      UmkmNotFoundError,
    );

    // Resident A deletes their own second product.
    await deleteResidentUmkmProduct(appDb, residentA, product2.id);
    const ownShopAfterDelete = await getResidentUmkmShop(appDb, residentA);
    expect(ownShopAfterDelete.shop?.products.map((p) => p.id)).toEqual([product1.id]);

    // Public endpoints show both shops before moderation.
    const publicBeforeHide = await listPublicUmkmShops(appDb);
    expect(publicBeforeHide.map((s) => s.id)).toContain(createdShop.id);
    const detailBeforeHide = await getPublicUmkmShopBySlug(appDb, createdShop.slug);
    expect(detailBeforeHide?.id).toBe(createdShop.id);
    expect(detailBeforeHide?.products.map((p) => p.id)).toEqual([product1.id]);

    // 7. Non-chairman cannot moderate shops.
    await expect(listChairmanUmkmShops(appDb, residentA)).rejects.toThrow(UmkmForbiddenError);
    await expect(
      moderateUmkmShop(appDb, treasurer, createdShop.id, { isHiddenByChairman: true }),
    ).rejects.toThrow(UmkmForbiddenError);

    // 8. Chairman hides and unhides Resident A's shop; hidden shop disappears from public read paths & audit is written.
    const hiddenShop = await moderateUmkmShop(appDb, chairman, createdShop.id, {
      isHiddenByChairman: true,
    });
    expect(hiddenShop.isHiddenByChairman).toBe(true);

    const publicWhileHidden = await listPublicUmkmShops(appDb);
    expect(publicWhileHidden.map((s) => s.id)).not.toContain(createdShop.id);
    expect(await getPublicUmkmShopBySlug(appDb, createdShop.slug)).toBeNull();

    const chairmanListWhileHidden = await listChairmanUmkmShops(appDb, chairman);
    expect(chairmanListWhileHidden.find((s) => s.id === createdShop.id)?.isHiddenByChairman).toBe(true);

    const unhiddenShop = await moderateUmkmShop(appDb, chairman, createdShop.id, {
      isHiddenByChairman: false,
    });
    expect(unhiddenShop.isHiddenByChairman).toBe(false);

    const publicAfterUnhide = await listPublicUmkmShops(appDb);
    expect(publicAfterUnhide.map((s) => s.id)).toContain(createdShop.id);
    expect((await getPublicUmkmShopBySlug(appDb, createdShop.slug))?.id).toBe(createdShop.id);

    const moderationAudits = await db
      .select({
        action: auditEvents.action,
        entityType: auditEvents.entityType,
        entityId: auditEvents.entityId,
        actorAppAccountId: auditEvents.actorAppAccountId,
      })
      .from(auditEvents)
      .where(eq(auditEvents.actorAppAccountId, chairmanAccountId));

    const umkmModerationEvents = moderationAudits.filter(
      (row) => row.action === "umkm.shop_moderated" && row.entityId === createdShop.id,
    );
    expect(umkmModerationEvents).toHaveLength(2);
    expect(umkmModerationEvents[0]?.entityType).toBe("umkm_shop");
  });
});
