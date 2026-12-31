import { describe, expect, it } from "vitest";
import { buildPortalRunningText } from "@/lib/portal/running-text";

describe("buildPortalRunningText", () => {
  it("returns null when both manual text and announcements are empty", () => {
    expect(buildPortalRunningText(null, [])).toBeNull();
    expect(buildPortalRunningText("   ", [])).toBeNull();
  });

  it("shows announcement body directly without title prefix when manual running text is empty", () => {
    const result = buildPortalRunningText(null, [
      {
        title: "Selamat Menikmati Hari Libur",
        body: "Hati-hati di perjalanan dan jaga kebersihan rumah.",
        eventDate: "2027-01-01",
        isPinned: true,
      },
    ]);
    expect(result).toBe("Hati-hati di perjalanan dan jaga kebersihan rumah.");
  });

  it("falls back to title only when announcement body is blank", () => {
    const result = buildPortalRunningText(null, [
      {
        title: "Pengumuman Singkat",
        body: "   ",
        eventDate: null,
        isPinned: false,
      },
    ]);
    expect(result).toBe("Pengumuman Singkat");
  });

  it("combines optional manual text with announcement bodies and deduplicates exact matches", () => {
    const result = buildPortalRunningText("Info Penting RT.05", [
      {
        title: "Judul Pertama",
        body: "Info Penting RT.05",
        eventDate: null,
        isPinned: false,
      },
      {
        title: "Kerja Bakti",
        body: "Kumpul di taman.",
        eventDate: "2027-01-10",
        isPinned: true,
      },
    ]);
    expect(result).toBe("Info Penting RT.05  •  Kumpul di taman.");
  });

  it("keeps full announcement bodies up to 300 characters, limits to 3 items, and truncates longer bodies cleanly", () => {
    const mediumBody =
      "Selamat menikmati libur Natal & Tahun Baru 2027! Semoga penuh kebahagiaan. Tetap jaga kesehatan di tengah cuaca yang tidak menentu ya warga.";
    const longBody = "Ini adalah isi pengumuman panjang. ".repeat(12).trim();
    const result = buildPortalRunningText(null, [
      { title: "Satu", body: mediumBody, eventDate: null, isPinned: true },
      { title: "Dua", body: longBody, eventDate: null, isPinned: false },
      { title: "Tiga", body: "Isi tiga", eventDate: null, isPinned: false },
      { title: "Empat", body: "Tidak tampil", eventDate: null, isPinned: false },
    ]);
    expect(result).not.toBeNull();
    expect(result).toContain(mediumBody);
    expect(result).not.toContain("Satu:");
    expect(result).not.toContain("Dua:");
    expect(result).toContain("…");
    expect(result).toContain("Isi tiga");
    expect(result).not.toContain("Tidak tampil");
  });
});
