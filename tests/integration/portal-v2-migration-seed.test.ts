import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { describe, expect, it } from "vitest";
import {
  billingYears,
  portalAnnouncements,
  portalContacts,
  portalLinks,
  portalSettings,
  pushSubscriptions,
  relationalSchema,
  rtSettings,
  rtUnits,
  umkmProducts,
  umkmShops,
} from "@/db/schema";

describe("Portal RT.05 v2 migration 0019 conditional initial content seed", () => {
  const migrationFolder = resolve(process.cwd(), "drizzle");
  const allMigrations = readdirSync(migrationFolder)
    .filter((name) => name.endsWith(".sql"))
    .sort();
  const priorMigrations = allMigrations.filter((name) => name < "0019_portal_rt05_hub.sql");
  const portalMigration = "0019_portal_rt05_hub.sql";

  it("upgrades an existing RT with open 2027 billing without altering v1 data and seeds initial RT.05 portal content with 0 UMKM", async () => {
    const client = new PGlite();
    const db = drizzle(client, { schema: relationalSchema });

    try {
      for (const name of priorMigrations) {
        await client.exec(readFileSync(resolve(migrationFolder, name), "utf8"));
      }

      const [unit] = await db
        .insert(rtUnits)
        .values({
          code: "05",
          rwCode: "04",
          name: "RT.05 RW.04 Jrebeng Wetan",
          village: "Jrebeng Wetan",
        })
        .returning({ id: rtUnits.id });

      await db.insert(rtSettings).values({
        rtUnitId: unit!.id,
        dueDay: 10,
        currency: "IDR",
      });

      await db.insert(billingYears).values({
        rtUnitId: unit!.id,
        year: 2027,
        status: "open",
      });

      // Apply v2 migration 0019 on top of existing v1.2.1 state
      await client.exec(readFileSync(resolve(migrationFolder, portalMigration), "utf8"));

      // Existing v1 billing year & settings stay untouched
      const years = await db.select().from(billingYears);
      expect(years).toHaveLength(1);
      expect(years[0]).toMatchObject({ year: 2027, status: "open", rtUnitId: unit!.id });

      const settingsRows = await db.select().from(rtSettings);
      expect(settingsRows).toHaveLength(1);
      expect(settingsRows[0]).toMatchObject({ dueDay: 10, currency: "IDR", rtUnitId: unit!.id });

      // Portal settings seeded
      const portalSettingRows = await db.select().from(portalSettings);
      expect(portalSettingRows).toHaveLength(1);
      expect(portalSettingRows[0]).toMatchObject({
        rtUnitId: unit!.id,
        portalTitle: "Portal RT.05",
        portalSubtitle: "Cek iuran bulanan, pantau CCTV, dan informasi seputar RT",
        runningText: null,
        runningTextEnabled: true,
        cctvUrl: "https://cctv-perumnas2.pages.dev",
        cctvLabel: "CCTV RT.05",
        cctvEmbedEnabled: false,
      });

      // Two public announcements seeded with corrected typo
      const announcements = await db.select().from(portalAnnouncements);
      expect(announcements).toHaveLength(2);
      const pinned = announcements.find((row) => row.title === "Selamat Menikmati Hari Libur");
      const isro = announcements.find((row) => row.title === "Rencana Kegiatan Isro' Mi'roj");
      expect(pinned).toMatchObject({ isPinned: true, isPublic: true, category: "umum" });
      expect(isro).toMatchObject({ isPinned: false, isPublic: true, category: "umum" });
      expect(isro?.body).toContain("Insyaallah");
      expect(isro?.body).not.toContain("Insyaalah");

      // One public emergency contact seeded
      const contacts = await db.select().from(portalContacts);
      expect(contacts).toHaveLength(1);
      expect(contacts[0]).toMatchObject({
        name: "Layanan Darurat Nasional",
        roleLabel: "Ambulans, Damkar & Polisi",
        category: "darurat",
        phone: "112",
        isPublic: true,
      });

      // Two Agustusan folder links seeded
      const links = await db.select().from(portalLinks);
      expect(links).toHaveLength(2);
      expect(links.every((row) => row.folderName === "Agustusan" && row.isPublic)).toBe(true);
      expect(links.map((row) => row.url).sort()).toEqual([
        "https://lpj-agustusan.vercel.app",
        "https://perumnas.tvtclard.workers.dev",
      ]);

      // UMKM & push start completely empty
      expect(await db.select().from(umkmShops)).toHaveLength(0);
      expect(await db.select().from(umkmProducts)).toHaveLength(0);
      expect(await db.select().from(pushSubscriptions)).toHaveLength(0);
    } finally {
      await client.close();
    }
  });

  it("leaves all 7 v2 tables empty when migrating a fresh database with no RT units", async () => {
    const client = new PGlite();
    const db = drizzle(client, { schema: relationalSchema });

    try {
      for (const name of allMigrations) {
        await client.exec(readFileSync(resolve(migrationFolder, name), "utf8"));
      }

      expect(await db.select().from(portalSettings)).toHaveLength(0);
      expect(await db.select().from(portalAnnouncements)).toHaveLength(0);
      expect(await db.select().from(portalContacts)).toHaveLength(0);
      expect(await db.select().from(portalLinks)).toHaveLength(0);
      expect(await db.select().from(umkmShops)).toHaveLength(0);
      expect(await db.select().from(umkmProducts)).toHaveLength(0);
      expect(await db.select().from(pushSubscriptions)).toHaveLength(0);
    } finally {
      await client.close();
    }
  });
});
