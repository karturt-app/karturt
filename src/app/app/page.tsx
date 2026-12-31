import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  CalendarClock,
  Cctv,
  Grid2x2,
  Megaphone,
  MessageSquareWarning,
  Phone,
  Pin,
  ShieldCheck,
  SlidersHorizontal,
  Store,
  WalletCards,
} from "lucide-react";
import { PaymentNotifications } from "@/components/payment-notifications";
import { PortalBottomNav } from "@/components/portal-bottom-nav";
import { PortalPageHeader } from "@/components/portal-page-header";
import { PortalPushPromptBanner } from "@/components/portal-push-bell";
import { PortalRunningText } from "@/components/portal-running-text";
import { SiteFooter } from "@/components/site-footer";
import { getDb } from "@/db/client";
import {
  getCurrentPrincipal,
  MfaEnrollmentRequiredError,
  UnauthenticatedError,
} from "@/lib/auth/principal";
import { getResidentProfile } from "@/lib/billing/resident-profile";
import { getTreasurerPaymentRequestQueue } from "@/lib/billing/treasurer-payment-requests";
import { jakartaBusinessDate } from "@/lib/officials/lifecycle";
import { buildPortalRunningText } from "@/lib/portal/running-text";
import { getAuthenticatedPortalSnapshot } from "@/lib/portal/service";
import { ANNOUNCEMENT_CATEGORY_LABELS } from "@/lib/portal/types";
import { getOfficialDashboardSummary } from "@/lib/reports/official-dashboard-summary";
import { listPublicUmkmShops } from "@/lib/umkm/service";

export const metadata: Metadata = {
  title: "Menu Utama Portal",
  alternates: { canonical: "/app" },
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const roleNames = {
  resident: "Warga RT.05",
  treasurer: "Bendahara RT.05",
  rt_chairman: "Ketua RT.05",
  system_admin: "System Admin",
} as const;

const rupiah = (amount: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);

function formatDateId(iso: string) {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Jakarta",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export default async function PortalHubPage() {
  let principal;
  try {
    principal = await getCurrentPrincipal();
  } catch (error) {
    if (error instanceof MfaEnrollmentRequiredError) redirect("/system/2fa/setup");
    if (error instanceof UnauthenticatedError) redirect("/login/warga");
    throw error;
  }

  const businessDate = jakartaBusinessDate();
  const db = getDb();

  const [portal, profile, treasurerRequests, officialSummary, umkmResult] = await Promise.all([
    getAuthenticatedPortalSnapshot(db, principal),
    principal.role === "resident" ? getResidentProfile(db, principal) : Promise.resolve(null),
    principal.role === "treasurer"
      ? getTreasurerPaymentRequestQueue(db, principal)
      : Promise.resolve(null),
    principal.role === "treasurer" || principal.role === "rt_chairman"
      ? getOfficialDashboardSummary(db, principal, businessDate)
      : Promise.resolve(null),
    listPublicUmkmShops(db)
      .then((data) => ({ ok: true as const, data }))
      .catch(() => ({ ok: false as const })),
  ]);

  const pendingRequestCount = treasurerRequests?.length ?? 0;
  const recentAnnouncements = portal.announcements.slice(0, 3);
  const cctvConfigured = Boolean(
    portal.settings.cctvUrl || portal.settings.cctvCameras.some((cam) => Boolean(cam.url)),
  );
  const tickerText = buildPortalRunningText(
    portal.settings.runningText,
    portal.announcements,
  );

  return (
    <main className="page-shell portal-with-bottom-nav">
      <PortalPageHeader principalRole={principal.role} />

      <PortalRunningText
        text={tickerText}
        enabled={portal.settings.runningTextEnabled}
      />

      {(principal.role === "resident" || principal.role === "treasurer") && (
        <PaymentNotifications accountId={principal.appAccountId} role={principal.role} />
      )}

      <PortalPushPromptBanner />

      <section className="portal-hub-shell" aria-labelledby="portal-hub-title">
        <header className="portal-hub-hero">
          <div className="portal-hub-greeting">
            <span className="account-badge">{roleNames[principal.role]}</span>
            <h1 id="portal-hub-title">
              {profile ? `Halo, ${profile.name}` : portal.settings.portalTitle}
            </h1>
            <p>
              {profile
                ? `Rumah ${profile.houseNumber} · Mau buka apa hari ini?`
                : portal.settings.portalSubtitle}
            </p>
          </div>

          {principal.role === "resident" && (
            <div className="portal-hub-hero-actions">
              <Link className="button button--primary" href="/app/iuran">
                Kartu Iuran Saya <ArrowRight size={15} aria-hidden="true" />
              </Link>
              <Link className="button button--secondary" href="/app/umkm-saya">
                <Store size={16} aria-hidden="true" /> Kelola Lapak Saya
              </Link>
            </div>
          )}

          {principal.role === "rt_chairman" && (
            <div className="portal-hub-hero-actions">
              <Link className="button button--primary" href="/app/portal-admin">
                <SlidersHorizontal size={16} aria-hidden="true" /> Kelola Portal
              </Link>
              <Link className="button button--secondary" href="/app/iuran">
                Kelola Iuran RT <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          )}

          {principal.role === "treasurer" && (
            <div className="portal-hub-hero-actions">
              <Link className="button button--primary" href="/app/iuran">
                Buka Antrean ({pendingRequestCount}) <ArrowRight size={15} aria-hidden="true" />
              </Link>
              <Link className="button button--secondary" href="/app/bendahara/tunai">
                Catat Tunai
              </Link>
            </div>
          )}
        </header>

        {principal.role === "rt_chairman" &&
          officialSummary?.showYearEndReminder &&
          officialSummary.nextYearToOpen && (
            <div className="year-end-banner" role="region" aria-label="Pengingat pembukaan tahun tagihan baru">
              <div className="year-end-banner-icon" aria-hidden="true">
                <CalendarClock size={22} />
              </div>
              <div className="year-end-banner-copy">
                <strong>Persiapan Tahun Buku {officialSummary.nextYearToOpen}</strong>
                <p>
                  Tahun tagihan {officialSummary.nextYearToOpen} belum dibuka. Buka sebelum 1 Januari{" "}
                  {officialSummary.nextYearToOpen} agar tagihan warga siap tepat waktu.
                </p>
              </div>
              <Link className="button button--primary year-end-banner-cta" href="/app/tarif">
                Buka tahun {officialSummary.nextYearToOpen} <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          )}

        {principal.role === "treasurer" && officialSummary && (
          <section className="official-summary-grid" aria-label="Pintasan ringkas Bendahara">
            <Link className="official-summary-card official-summary-card--link" href="/app/iuran">
              <span className="official-summary-label">Antrean verifikasi transfer</span>
              <strong className={`official-summary-value${pendingRequestCount > 0 ? " is-alert" : ""}`}>
                {pendingRequestCount} pengajuan
              </strong>
              <span className="official-summary-sub">
                {pendingRequestCount > 0 ? "Ketuk untuk periksa sekarang" : "Antrean bersih"}
              </span>
            </Link>
            <Link className="official-summary-card official-summary-card--link" href="/app/laporan">
              <span className="official-summary-label">Diterima · {officialSummary.currentMonthLabel}</span>
              <strong className="official-summary-value">{rupiah(officialSummary.currentMonthReceived)}</strong>
              <span className="official-summary-sub">
                Realisasi {officialSummary.currentMonthRealizationPct}% dari target bulan ini
              </span>
            </Link>
            <Link className="official-summary-card official-summary-card--link" href="/app/laporan">
              <span className="official-summary-label">Tunggakan lewat jatuh tempo</span>
              <strong className={`official-summary-value${officialSummary.overdueTotalAmount > 0 ? " is-alert" : ""}`}>
                {rupiah(officialSummary.overdueTotalAmount)}
              </strong>
              <span className="official-summary-sub">
                {officialSummary.overdueHouseholdCount} rumah · {officialSummary.overduePeriodCount} periode
              </span>
            </Link>
          </section>
        )}

        {principal.role === "rt_chairman" && officialSummary && (
          <section className="official-summary-grid official-summary-grid--chairman" aria-label="Ringkasan cepat Ketua RT">
            <Link className="official-summary-card official-summary-card--link" href="/app/iuran">
              <span className="official-summary-label">Realisasi · {officialSummary.currentMonthLabel}</span>
              <strong className="official-summary-value">{officialSummary.currentMonthRealizationPct}%</strong>
              <span className="official-summary-sub">{rupiah(officialSummary.currentMonthReceived)} masuk</span>
            </Link>
            <Link className="official-summary-card official-summary-card--link" href="/app/laporan">
              <span className="official-summary-label">Tunggakan lewat jatuh tempo</span>
              <strong className={`official-summary-value${officialSummary.overdueTotalAmount > 0 ? " is-alert" : ""}`}>
                {rupiah(officialSummary.overdueTotalAmount)}
              </strong>
              <span className="official-summary-sub">
                {officialSummary.overdueHouseholdCount} rumah · {officialSummary.activeHouseholdCount} rumah aktif
              </span>
            </Link>
          </section>
        )}

        {principal.role === "system_admin" && (
          <section className="portal-admin-quickstrip" aria-label="Pintasan System Admin">
            <div className="portal-admin-quickstrip-copy">
              <ShieldCheck size={20} aria-hidden="true" />
              <div>
                <strong>Operasional Sistem</strong>
                <p>Pantau kesehatan server, pulihkan akses akun, dan tinjau catatan audit.</p>
              </div>
            </div>
            <div className="portal-admin-quickstrip-actions">
              <Link className="button button--primary" href="/system/kesehatan">
                Kesehatan sistem
              </Link>
              <Link className="button button--secondary" href="/system/akun">
                Pulihkan akun
              </Link>
              <Link className="button button--secondary" href="/app/aktivitas">
                Riwayat aktivitas
              </Link>
            </div>
          </section>
        )}

        <section className="portal-bento" aria-label="Menu layanan utama Portal RT.05">
          <Link className="portal-tile portal-tile--primary" href="/app/iuran">
            <div className="portal-tile-head">
              <span className="portal-tile-icon">
                <WalletCards size={24} aria-hidden="true" />
              </span>
              <span className="portal-tile-badge">Utama</span>
            </div>
            <div className="portal-tile-body">
              <h2>Kartu Iuran RT</h2>
              <p>
                {principal.role === "resident"
                  ? "Lihat tagihan bulanan, kirim bukti transfer, atau cek riwayat lunas."
                  : principal.role === "treasurer"
                    ? "Cek antrean transfer warga, catat bayar tunai, dan lihat laporan kas."
                    : "Atur data rumah warga, buka tahun tagihan 2027, dan pantau laporan kas RT."}
              </p>
            </div>
            <span className="portal-tile-cta">Buka Kartu Iuran</span>
          </Link>

          <Link className="portal-tile portal-tile--cctv" href="/app/cctv">
            <div className="portal-tile-head">
              <span className="portal-tile-icon">
                <Cctv size={24} aria-hidden="true" />
              </span>
              {cctvConfigured ? (
                <span className="portal-tile-status is-experimental">Percobaan</span>
              ) : (
                <span className="portal-tile-status">Belum dipasang</span>
              )}
            </div>
            <div className="portal-tile-body">
              <h2>{portal.settings.cctvLabel}</h2>
              <p>
                Tonton siaran kamera lingkungan RT.05 secara langsung di dalam portal ini.
              </p>
            </div>
            <span className="portal-tile-cta">Buka CCTV</span>
          </Link>

          <Link className="portal-tile" href="/umkm">
            <div className="portal-tile-head">
              <span className="portal-tile-icon">
                <Store size={22} aria-hidden="true" />
              </span>
              <span className="portal-tile-count">
                {umkmResult.ok ? `${umkmResult.data.length} lapak` : "Belum bisa dimuat"}
              </span>
            </div>
            <div className="portal-tile-body">
              <h2>UMKM Warga</h2>
              <p>Lihat jualan tetangga RT.05, cek harga, dan pesan langsung lewat WhatsApp.</p>
            </div>
            <span className="portal-tile-cta">Jelajahi UMKM</span>
          </Link>

          <Link className="portal-tile" href="/app/lapor">
            <div className="portal-tile-head">
              <span className="portal-tile-icon">
                <MessageSquareWarning size={22} aria-hidden="true" />
              </span>
              <span className="portal-tile-count">Keamanan</span>
            </div>
            <div className="portal-tile-body">
              <h2>Laporan Warga</h2>
              <p>Laporkan gangguan keamanan, lampu jalan mati, atau kejadian di sekitar RT.05.</p>
            </div>
            <span className="portal-tile-cta">Buat atau cek laporan</span>
          </Link>

          <Link className="portal-tile" href="/app/info">
            <div className="portal-tile-head">
              <span className="portal-tile-icon">
                <Megaphone size={22} aria-hidden="true" />
              </span>
              <span className="portal-tile-count">{portal.counts.announcements} kabar</span>
            </div>
            <div className="portal-tile-body">
              <h2>Info &amp; Pengumuman</h2>
              <p>Kabar terbaru dari pengurus, informasi RT, dan agenda kerja bakti.</p>
            </div>
            <span className="portal-tile-cta">Baca pengumuman</span>
          </Link>

          <Link className="portal-tile" href="/app/kontak">
            <div className="portal-tile-head">
              <span className="portal-tile-icon">
                <Phone size={22} aria-hidden="true" />
              </span>
              <span className="portal-tile-count">{portal.counts.contacts} nomor</span>
            </div>
            <div className="portal-tile-body">
              <h2>Kontak Penting</h2>
              <p>Telepon atau chat WhatsApp pengurus dan nomor layanan darurat.</p>
            </div>
            <span className="portal-tile-cta">Lihat daftar nomor</span>
          </Link>

          <Link className="portal-tile" href="/app/layanan">
            <div className="portal-tile-head">
              <span className="portal-tile-icon">
                <Grid2x2 size={22} aria-hidden="true" />
              </span>
              <span className="portal-tile-count">{portal.counts.links} file</span>
            </div>
            <div className="portal-tile-body">
              <h2>Folder Laporan &amp; Arsip</h2>
              <p>Folder dokumen kegiatan RT seperti Idul Adha dan Agustusan.</p>
            </div>
            <span className="portal-tile-cta">Buka folder arsip</span>
          </Link>

          {principal.role === "resident" && (
            <Link className="portal-tile" href="/app/umkm-saya">
              <div className="portal-tile-head">
                <span className="portal-tile-icon">
                  <Store size={22} aria-hidden="true" />
                </span>
                <span className="portal-tile-badge">Toko Saya</span>
              </div>
              <div className="portal-tile-body">
                <h2>Kelola Lapak Saya</h2>
                <p>Buka lapak jualan, tambah produk + foto, dan atur nomor WhatsApp pesanan.</p>
              </div>
              <span className="portal-tile-cta">Kelola lapak</span>
            </Link>
          )}

          {principal.role === "rt_chairman" && (
            <Link className="portal-tile portal-tile--admin" href="/app/portal-admin">
              <div className="portal-tile-head">
                <span className="portal-tile-icon">
                  <SlidersHorizontal size={22} aria-hidden="true" />
                </span>
                <span className="portal-tile-badge">Ketua RT</span>
              </div>
              <div className="portal-tile-body">
                <h2>Kelola Portal RT.05</h2>
                <p>Tulis pengumuman baru, ubah link CCTV, atau rapikan daftar kontak dan tautan.</p>
              </div>
              <span className="portal-tile-cta">Buka pengaturan</span>
            </Link>
          )}
        </section>

        <section className="portal-hub-feed" aria-labelledby="hub-recent-info-title">
          <div className="portal-section-head">
            <div>
              <p className="eyebrow portal-eyebrow">Kabar lingkungan</p>
              <h2 id="hub-recent-info-title">Pengumuman terbaru</h2>
            </div>
            <Link className="portal-inline-link" href="/app/info">
              Lihat semua
            </Link>
          </div>

          {recentAnnouncements.length > 0 ? (
            <div className="portal-public-announcements">
              {recentAnnouncements.map((item) => (
                <article
                  key={item.id}
                  className={`portal-announcement-card${item.isPinned ? " is-pinned" : ""}`}
                >
                  <div className="portal-card-meta">
                    <span className={`portal-cat-badge portal-cat-badge--${item.category}`}>
                      {ANNOUNCEMENT_CATEGORY_LABELS[item.category]}
                    </span>
                    {item.isPinned && (
                      <span className="portal-pin-badge">
                        <Pin size={12} aria-hidden="true" /> Penting
                      </span>
                    )}
                    <time dateTime={item.createdAt}>{formatDateId(item.createdAt)}</time>
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                </article>
              ))}
            </div>
          ) : (
            <div className="portal-empty-card">
              <Megaphone size={22} aria-hidden="true" />
              <div>
                <strong>Belum ada pengumuman baru</strong>
                <p>
                  {principal.role === "rt_chairman"
                    ? "Tulis pengumuman pertama warga lewat menu Kelola Portal RT.05."
                    : "Kalau ada kabar atau jadwal baru dari pengurus, langsung muncul di sini."}
                </p>
              </div>
            </div>
          )}
        </section>
      </section>

      <SiteFooter />
      <PortalBottomNav />
    </main>
  );
}
