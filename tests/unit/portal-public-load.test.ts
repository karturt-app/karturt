import { describe, expect, it } from "vitest";
import { loadPublicHomeData, type PublicHomeLoaders } from "@/lib/portal/public-load";

function makeLoaders(overrides: Partial<PublicHomeLoaders> = {}): PublicHomeLoaders {
  return {
    resolveRtUnitId: async () => "rt-05-id",
    loadSettings: async () => ({
      portalTitle: "Portal RT.05",
      portalSubtitle: "Cek iuran bulanan, pantau CCTV, dan informasi seputar RT",
      runningText: "Kerja bakti Minggu pagi",
      runningTextEnabled: true,
    }),
    loadAnnouncements: async () => [
      {
        id: "ann-1",
        title: "Kerja Bakti",
        body: "Jam 07.00 di lapangan",
        category: "kerja_bakti",
        isPinned: true,
        isPublic: true,
        eventDate: "2027-01-10",
        createdAt: "2026-12-30T01:00:00.000Z",
        updatedAt: "2026-12-30T01:00:00.000Z",
      },
    ],
    loadContacts: async () => [
      {
        id: "cnt-1",
        name: "Layanan Darurat Nasional",
        roleLabel: "Ambulans, Damkar & Polisi",
        category: "darurat",
        phone: "112",
        whatsapp: null,
        notes: "Bebas pulsa 24 jam",
        isPublic: true,
        sortOrder: 0,
        updatedAt: "2026-12-30T01:00:00.000Z",
      },
    ],
    loadLinks: async () => [
      {
        id: "lnk-1",
        title: "LPJ Agustusan",
        description: "Laporan HUT RI",
        url: "https://lpj-agustusan.vercel.app",
        folderName: "Agustusan",
        category: "laporan",
        iconKey: "file-text",
        openMode: "new_tab",
        isPublic: true,
        sortOrder: 0,
        updatedAt: "2026-12-30T01:00:00.000Z",
      },
    ],
    loadUmkm: async () => [
      {
        id: "shop-1",
        slug: "dapur-sari",
        name: "Dapur Bu Sari",
        category: "makanan",
        description: "Jajanan pagi",
        houseLabel: "BLOK C1",
        whatsapp: "08123456789",
        openHours: "07.00 - 15.00",
        isOpen: true,
        isHiddenByChairman: false,
        productCount: 1,
        previewProducts: [],
        createdAt: "2026-12-30T01:00:00.000Z",
        updatedAt: "2026-12-30T01:00:00.000Z",
      },
    ],
    ...overrides,
  };
}

describe("loadPublicHomeData", () => {
  it("returns populated sections when all loaders succeed", async () => {
    const result = await loadPublicHomeData(makeLoaders());
    expect(result.allSectionsFailed).toBe(false);
    expect(result.settings.ok).toBe(true);
    expect(result.announcements.ok && result.announcements.data).toHaveLength(1);
    expect(result.contacts.ok && result.contacts.data).toHaveLength(1);
    expect(result.links.ok && result.links.data).toHaveLength(1);
    expect(result.umkm.ok && result.umkm.data).toHaveLength(1);
  });

  it("distinguishes legitimate empty arrays (ok: true) from failures", async () => {
    const result = await loadPublicHomeData(
      makeLoaders({
        resolveRtUnitId: async () => null,
        loadUmkm: async () => [],
      }),
    );
    expect(result.allSectionsFailed).toBe(false);
    expect(result.announcements).toEqual({ ok: true, data: [] });
    expect(result.contacts).toEqual({ ok: true, data: [] });
    expect(result.links).toEqual({ ok: true, data: [] });
    expect(result.umkm).toEqual({ ok: true, data: [] });
  });

  it("isolates a single-section failure without blanking healthy sections", async () => {
    const result = await loadPublicHomeData(
      makeLoaders({
        loadContacts: async () => {
          throw new Error("DB timeout");
        },
      }),
    );
    expect(result.allSectionsFailed).toBe(false);
    expect(result.contacts).toEqual({ ok: false });
    expect(result.announcements.ok && result.announcements.data).toHaveLength(1);
    expect(result.links.ok && result.links.data).toHaveLength(1);
    expect(result.umkm.ok && result.umkm.data).toHaveLength(1);
  });

  it("marks all sections failed when RT lookup and UMKM loader fail (database unreachable)", async () => {
    const result = await loadPublicHomeData(
      makeLoaders({
        resolveRtUnitId: async () => {
          throw new Error("ECONNREFUSED");
        },
        loadUmkm: async () => {
          throw new Error("ECONNREFUSED");
        },
      }),
    );
    expect(result.allSectionsFailed).toBe(true);
    expect(result.settings).toEqual({ ok: false });
    expect(result.announcements).toEqual({ ok: false });
    expect(result.contacts).toEqual({ ok: false });
    expect(result.links).toEqual({ ok: false });
    expect(result.umkm).toEqual({ ok: false });
  });

  it("recovers cleanly on subsequent load after transient failure", async () => {
    let shouldFail = true;
    const loaders = makeLoaders({
      resolveRtUnitId: async () => {
        if (shouldFail) throw new Error("temporary outage");
        return "rt-05-id";
      },
      loadUmkm: async () => {
        if (shouldFail) throw new Error("temporary outage");
        return [];
      },
    });

    const first = await loadPublicHomeData(loaders);
    expect(first.allSectionsFailed).toBe(true);

    shouldFail = false;
    const second = await loadPublicHomeData(loaders);
    expect(second.allSectionsFailed).toBe(false);
    expect(second.contacts.ok && second.contacts.data).toHaveLength(1);
    expect(second.links.ok && second.links.data).toHaveLength(1);
    expect(second.umkm).toEqual({ ok: true, data: [] });
  });
});
