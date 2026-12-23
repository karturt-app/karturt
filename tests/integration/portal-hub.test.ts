import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { AppDatabase } from "../../src/db/client";
import { appAccounts, auditEvents } from "../../src/db/schema";
import type { Principal } from "../../src/lib/auth/permissions";
import {
  createPortalAnnouncement,
  createPortalContact,
  createPortalLink,
  DEFAULT_CCTV_URL,
  deletePortalAnnouncement,
  deletePortalContact,
  deletePortalLink,
  getAuthenticatedPortalSnapshot,
  getPublicPortalSnapshot,
  PortalForbiddenError,
  PortalNotFoundError,
  PortalValidationError,
  updatePortalAnnouncement,
  updatePortalContact,
  updatePortalLink,
  updatePortalSettings,
} from "../../src/lib/portal/service";
import {
  createHousehold,
  createRt,
  createTestDatabase,
  ensureTestChairman,
} from "../helpers/database";

describe("Portal RT.05 Hub domain & visibility", () => {
  let testDatabase: Awaited<ReturnType<typeof createTestDatabase>>;

  beforeAll(async () => {
    testDatabase = await createTestDatabase();
  });

  afterAll(async () => {
    if (testDatabase) await testDatabase.close();
  });

  it("starts with empty public & authenticated snapshots (fresh start), manages settings/announcements/contacts/links, enforces visibility & RBAC, rejects unsafe URLs, and records audit events", async () => {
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

    const residentHousehold = await createHousehold(db, rtUnitId, { number: "B-05" });
    const resident: Principal = {
      authUserId: "resident-auth-id",
      appAccountId: "resident-account-id",
      role: "resident",
      rtUnitId,
      householdId: residentHousehold.householdId,
      personId: residentHousehold.personId,
    };

    const treasurer: Principal = {
      authUserId: "treasurer-auth-id",
      appAccountId: "treasurer-account-id",
      role: "treasurer",
      rtUnitId,
      householdId: null,
      personId: residentHousehold.personId,
    };

    // 1. Fresh-start empty snapshots (no hardcoded/fake items).
    const initialPublic = await getPublicPortalSnapshot(appDb);
    expect(initialPublic).toEqual({
      portalTitle: "Portal RT.05",
      portalSubtitle: "Cek iuran bulanan, pantau CCTV lingkungan, baca pengumuman, dan hubungi pengurus dari satu halaman.",
      runningText: null,
      runningTextEnabled: true,
      announcements: [],
      contacts: [],
      links: [],
    });

    const initialHub = await getAuthenticatedPortalSnapshot(appDb, resident);
    expect(initialHub).toEqual({
      settings: {
        rtUnitId,
        portalTitle: "Portal RT.05",
        portalSubtitle: "Cek iuran bulanan, pantau CCTV lingkungan, baca pengumuman, dan hubungi pengurus dari satu halaman.",
        runningText: null,
        runningTextEnabled: true,
        cctvUrl: "https://cctv-perumnas2.pages.dev",
        cctvLabel: "CCTV RT.05",
        cctvNote: null,
        cctvEmbedEnabled: false,
        cctvCameras: [],
        updatedAt: null,
      },
      announcements: [],
      contacts: [],
      links: [],
      counts: {
        announcements: 0,
        contacts: 0,
        links: 0,
        cameras: 0,
      },
    });
    expect(initialHub.settings.cctvUrl).toBe(DEFAULT_CCTV_URL);

    // 2. Non-chairman roles receive PortalForbiddenError.
    await expect(
      updatePortalSettings(appDb, resident, {
        portalTitle: "Portal RT.05",
        portalSubtitle: "Subjudul percobaan dari warga",
        cctvUrl: "https://cctv.rt05.example.com",
        cctvLabel: "CCTV Utama",
        cctvNote: null,
        cctvEmbedEnabled: false,
        cctvCameras: [],
      }),
    ).rejects.toThrow(PortalForbiddenError);

    await expect(
      createPortalAnnouncement(appDb, treasurer, {
        title: "Coba dari Bendahara",
        body: "Bendahara tidak boleh membuat pengumuman portal.",
        category: "umum",
        isPinned: false,
        isPublic: true,
        eventDate: null,
      }),
    ).rejects.toThrow(PortalForbiddenError);

    await expect(
      createPortalContact(appDb, resident, {
        name: "Kontak Ilegal",
        roleLabel: "Warga",
        category: "pengurus",
        phone: "08123456789",
        whatsapp: null,
        notes: null,
        isPublic: true,
        sortOrder: 0,
      }),
    ).rejects.toThrow(PortalForbiddenError);

    await expect(
      createPortalLink(appDb, treasurer, {
        title: "Tautan Ilegal",
        description: "Bendahara tidak boleh menambah tautan portal.",
        url: "https://rt05.example.com",
        category: "layanan",
        iconKey: "globe",
        openMode: "new_tab",
        isPublic: true,
        sortOrder: 0,
      }),
    ).rejects.toThrow(PortalForbiddenError);

    // 3. Invalid URLs (javascript:alert(1)) rejected with PortalValidationError.
    await expect(
      updatePortalSettings(appDb, chairman, {
        portalTitle: "Portal RT.05",
        portalSubtitle: "Portal resmi warga RT.05",
        cctvUrl: "javascript:alert(1)",
        cctvLabel: "CCTV Utama",
        cctvNote: null,
        cctvEmbedEnabled: false,
        cctvCameras: [],
      }),
    ).rejects.toThrow(PortalValidationError);

    await expect(
      createPortalLink(appDb, chairman, {
        title: "Tautan Berbahaya",
        description: "Skrip berbahaya harus ditolak.",
        url: "javascript:alert(1)",
        category: "layanan",
        iconKey: "globe",
        openMode: "new_tab",
        isPublic: true,
        sortOrder: 0,
      }),
    ).rejects.toThrow(PortalValidationError);

    // 4. Chairman updates portal settings + CCTV URL + cameras.
    const savedSettings = await updatePortalSettings(appDb, chairman, {
      portalTitle: "Portal Warga RT.05 RW.02",
      portalSubtitle: "Pusat informasi, iuran, CCTV, dan layanan warga RT.05.",
      cctvUrl: "https://cctv.sekawandigital.my.id/rt05",
      cctvLabel: "Pantauan CCTV RT.05",
      cctvNote: "Gunakan akun warga aktif untuk membuka pantauan gerbang.",
      cctvEmbedEnabled: true,
      cctvCameras: [
        {
          id: "cam-gerbang",
          name: "Kamera Gerbang Utama",
          location: "Pintu Masuk Blok A",
          url: "https://cctv.sekawandigital.my.id/rt05/gerbang",
          status: "online",
        },
        {
          id: "cam-pos",
          name: "Kamera Pos Ronda",
          location: "Pos Kamling RT.05",
          url: null,
          status: "maintenance",
        },
      ],
    });
    expect(savedSettings).toMatchObject({
      rtUnitId,
      portalTitle: "Portal Warga RT.05 RW.02",
      cctvUrl: "https://cctv.sekawandigital.my.id/rt05",
      cctvLabel: "Pantauan CCTV RT.05",
      cctvEmbedEnabled: true,
    });
    expect(savedSettings.cctvCameras).toHaveLength(2);
    expect(savedSettings.updatedAt).not.toBeNull();

    // Update settings again to verify upsert/update path.
    const updatedSettings = await updatePortalSettings(appDb, chairman, {
      portalTitle: "Portal RT.05 Terpadu",
      portalSubtitle: "Satu pintu iuran, pengumuman, kontak, dan CCTV RT.05.",
      cctvUrl: "https://cctv.sekawandigital.my.id/rt05-live",
      cctvLabel: "CCTV Lingkungan RT.05",
      cctvNote: "Aktif 24 jam.",
      cctvEmbedEnabled: true,
      cctvCameras: savedSettings.cctvCameras,
    });
    expect(updatedSettings.portalTitle).toBe("Portal RT.05 Terpadu");
    expect(updatedSettings.cctvUrl).toBe("https://cctv.sekawandigital.my.id/rt05-live");

    // 5. Create public & resident-only announcements, contacts, and links.
    const publicAnnouncement = await createPortalAnnouncement(appDb, chairman, {
      title: "Kerja Bakti Minggu Pagi",
      body: "Mohon partisipasi seluruh warga membersihkan saluran air mulai pukul 07.00 WIB.",
      category: "kerja_bakti",
      isPinned: true,
      isPublic: true,
      eventDate: "2026-08-16",
    });
    const internalAnnouncement = await createPortalAnnouncement(appDb, chairman, {
      title: "Jadwal Ronda Internal Blok B",
      body: "Daftar petugas ronda malam khusus warga RT.05 minggu ini.",
      category: "ronda",
      isPinned: false,
      isPublic: false,
      eventDate: null,
    });

    const publicContact = await createPortalContact(appDb, chairman, {
      name: "Pos Keamanan RT.05",
      roleLabel: "Keamanan 24 Jam",
      category: "keamanan",
      phone: "0812-3456-7890",
      whatsapp: "081234567890",
      notes: "Siaga malam di pos gerbang.",
      isPublic: true,
      sortOrder: 1,
    });
    const internalContact = await createPortalContact(appDb, chairman, {
      name: "Koordinator Ronda Malam",
      roleLabel: "Koordinator Internal",
      category: "pengurus",
      phone: "0813-9999-0001",
      whatsapp: null,
      notes: "Khusus koordinasi internal warga.",
      isPublic: false,
      sortOrder: 2,
    });

    const publicLink = await createPortalLink(appDb, chairman, {
      title: "Formulir Pengantar RT",
      description: "Panduan pengajuan surat pengantar domisili dan KTP.",
      url: "https://sekawandigital.my.id/pengantar",
      category: "layanan",
      iconKey: "file-text",
      openMode: "new_tab",
      isPublic: true,
      sortOrder: 1,
    });
    const internalLink = await createPortalLink(appDb, chairman, {
      title: "Arsip Notulen Rapat Warga",
      description: "Dokumen internal hasil rapat bulanan RT.05.",
      url: "https://sekawandigital.my.id/notulen-internal",
      category: "laporan",
      iconKey: "folder",
      openMode: "embed",
      isPublic: false,
      sortOrder: 2,
    });

    // 6. Verify public snapshot returns ONLY isPublic: true items while authenticated hub returns all items.
    const publicSnapshot = await getPublicPortalSnapshot(appDb);
    expect(publicSnapshot.portalTitle).toBe("Portal RT.05 Terpadu");
    expect(publicSnapshot.announcements.map((a) => a.id)).toEqual([publicAnnouncement.id]);
    expect(publicSnapshot.contacts.map((c) => c.id)).toEqual([publicContact.id]);
    expect(publicSnapshot.links.map((l) => l.id)).toEqual([publicLink.id]);

    const hubSnapshot = await getAuthenticatedPortalSnapshot(appDb, resident);
    expect(hubSnapshot.settings.cctvUrl).toBe("https://cctv.sekawandigital.my.id/rt05-live");
    expect(hubSnapshot.announcements.map((a) => a.id)).toEqual([
      publicAnnouncement.id,
      internalAnnouncement.id,
    ]);
    expect(hubSnapshot.contacts.map((c) => c.id)).toEqual([publicContact.id, internalContact.id]);
    expect(hubSnapshot.links.map((l) => l.id)).toEqual([publicLink.id, internalLink.id]);
    expect(hubSnapshot.counts).toEqual({
      announcements: 2,
      contacts: 2,
      links: 2,
      cameras: 2,
    });

    // 7. Update and delete announcements, contacts, and links.
    const editedAnnouncement = await updatePortalAnnouncement(appDb, chairman, internalAnnouncement.id, {
      title: "Jadwal Ronda Internal Blok B (Revisi)",
      body: "Daftar petugas ronda diperbarui untuk akhir pekan.",
      category: "ronda",
      isPinned: false,
      isPublic: false,
      eventDate: "2026-08-22",
    });
    expect(editedAnnouncement.title).toBe("Jadwal Ronda Internal Blok B (Revisi)");

    const editedContact = await updatePortalContact(appDb, chairman, internalContact.id, {
      name: "Koordinator Ronda Malam RT.05",
      roleLabel: "Koordinator Keamanan",
      category: "keamanan",
      phone: "0813-9999-0002",
      whatsapp: "081399990002",
      notes: "Nomor terbaru.",
      isPublic: false,
      sortOrder: 3,
    });
    expect(editedContact.phone).toBe("0813-9999-0002");

    const editedLink = await updatePortalLink(appDb, chairman, internalLink.id, {
      title: "Arsip Notulen Rapat 2026",
      description: "Ringkasan rapat warga terbaru.",
      url: "https://sekawandigital.my.id/notulen-2026",
      category: "laporan",
      iconKey: "folder",
      openMode: "new_tab",
      isPublic: false,
      sortOrder: 4,
    });
    expect(editedLink.title).toBe("Arsip Notulen Rapat 2026");

    await deletePortalAnnouncement(appDb, chairman, internalAnnouncement.id);
    await deletePortalContact(appDb, chairman, internalContact.id);
    await deletePortalLink(appDb, chairman, internalLink.id);

    // Deleting an already-deleted or non-UUID item throws PortalNotFoundError.
    await expect(deletePortalAnnouncement(appDb, chairman, internalAnnouncement.id)).rejects.toThrow(
      PortalNotFoundError,
    );
    await expect(deletePortalLink(appDb, chairman, "not-a-uuid")).rejects.toThrow(
      PortalNotFoundError,
    );

    const hubAfterDelete = await getAuthenticatedPortalSnapshot(appDb, resident);
    expect(hubAfterDelete.counts).toEqual({
      announcements: 1,
      contacts: 1,
      links: 1,
      cameras: 2,
    });

    // 8. Verify audit events are recorded for all portal actions.
    const recordedAudits = await db
      .select({
        action: auditEvents.action,
        entityType: auditEvents.entityType,
        actorAppAccountId: auditEvents.actorAppAccountId,
      })
      .from(auditEvents)
      .where(eq(auditEvents.actorAppAccountId, chairmanAccountId));

    const actions = recordedAudits.map((row) => row.action);
    expect(actions).toContain("portal.settings_updated");
    expect(actions).toContain("portal.announcement_saved");
    expect(actions).toContain("portal.announcement_deleted");
    expect(actions).toContain("portal.contact_saved");
    expect(actions).toContain("portal.contact_deleted");
    expect(actions).toContain("portal.link_saved");
    expect(actions).toContain("portal.link_deleted");
  });
});
