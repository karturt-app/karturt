import { ResidentCard } from "@/components/resident-card";
import { PaymentNotifications } from "@/components/payment-notifications";
import { getResidentProfile } from "@/lib/billing/resident-profile";
import { jakartaBusinessDate } from "@/lib/officials/lifecycle";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ArrowRight, CalendarClock, Settings } from "lucide-react";
import { Brand } from "@/components/brand";
import { SiteFooter } from "@/components/site-footer";
import { SignOutButton } from "@/components/sign-out-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { TreasurerDashboard } from "@/components/treasurer-dashboard";
import Link from "next/link";
import { getDb } from "@/db/client";
import {
  getCurrentPrincipal,
  UnauthenticatedError,
  MfaEnrollmentRequiredError,
} from "@/lib/auth/principal";
import { getTreasurerPaymentRequestQueue } from "@/lib/billing/treasurer-payment-requests";
import { getOfficialDashboardSummary } from "@/lib/reports/official-dashboard-summary";

export const metadata: Metadata = {
  title: "Ruang akun",
  alternates: { canonical: "/app" },
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const roleNames = {
  resident: "Warga",
  treasurer: "Bendahara",
  rt_chairman: "Ketua RT",
  system_admin: "System Admin",
} as const;

const rupiah = (amount: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);

export default async function AccountHomePage() {
  let principal;
  try {
    principal = await getCurrentPrincipal();
  } catch (error) {
    if (error instanceof MfaEnrollmentRequiredError)
      redirect("/system/2fa/setup");
    if (error instanceof UnauthenticatedError) redirect("/login/warga");
    throw error;
  }
  const businessDate = jakartaBusinessDate();
  const db = getDb();
  const profile =
    principal.role === "resident"
      ? await getResidentProfile(db, principal)
      : null;
  const [treasurerRequests, officialSummary] =
    principal.role === "treasurer"
      ? await Promise.all([
          getTreasurerPaymentRequestQueue(db, principal),
          getOfficialDashboardSummary(db, principal, businessDate),
        ])
      : principal.role === "rt_chairman"
        ? [null, await getOfficialDashboardSummary(db, principal, businessDate)]
        : [null, null];

  return (
    <main className="page-shell">
      <header className="topbar">
        <Brand compact />
        <div className="topbar-actions">
          <ThemeToggle />
          <details className="account-tools">
            <summary aria-label="Pengaturan akun" title="Pengaturan akun">
              <Settings size={16} aria-hidden="true" />
              <span className="account-tools-label">Pengaturan akun</span>
            </summary>
            <nav className="account-tools-links" aria-label="Pengaturan akun">
              {(principal.role === "rt_chairman" || principal.role === "system_admin") && (
                <Link href="/app/aktivitas">Riwayat aktivitas</Link>
              )}
              <Link href="/app/keamanan">Keamanan akun</Link>
            </nav>
          </details>
          <SignOutButton />
        </div>
      </header>
      {profile ? (
        <>
          <PaymentNotifications accountId={principal.appAccountId} role="resident" />
          <ResidentCard profile={profile} businessDate={businessDate} />
        </>
      ) : principal.role === "treasurer" ? (
        <>
          <TreasurerDashboard requests={treasurerRequests ?? []} summary={officialSummary} />
          <PaymentNotifications accountId={principal.appAccountId} role="treasurer" />
        </>
      ) : principal.role === "rt_chairman" ? (
        <section className="app-card role-overview" aria-labelledby="chairman-overview-title">
          <span className="account-badge">{roleNames[principal.role]}</span>
          <h1 id="chairman-overview-title">Kelola RT</h1>
          <p>Pantau ringkasan iuran RT dan pilih tugas yang ingin dikerjakan.</p>

          {officialSummary?.showYearEndReminder && officialSummary.nextYearToOpen && (
            <div className="year-end-banner" role="region" aria-label="Pengingat pembukaan tahun tagihan baru">
              <div className="year-end-banner-icon" aria-hidden="true">
                <CalendarClock size={22} />
              </div>
              <div className="year-end-banner-copy">
                <strong>Persiapan Tahun Buku {officialSummary.nextYearToOpen}</strong>
                <p>
                  Tahun tagihan {officialSummary.nextYearToOpen} belum dibuka. Buka sebelum 1 Januari {officialSummary.nextYearToOpen} agar tagihan seluruh rumah aktif siap tepat waktu.
                </p>
              </div>
              <Link className="button button--primary year-end-banner-cta" href="/app/tarif">
                Buka tahun {officialSummary.nextYearToOpen} <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          )}

          {officialSummary && (
            <section className="official-summary-grid official-summary-grid--chairman" aria-label="Ringkasan kondisi RT">
              <Link className="official-summary-card official-summary-card--link" href="/app/tarif">
                <span className="official-summary-label">Tahun buku aktif</span>
                <strong className="official-summary-value">
                  {officialSummary.activeBillingYear ?? "Belum ada"}
                </strong>
                <span className="official-summary-sub">
                  {officialSummary.activeBillingYear ? "Status terbuka" : "Buka di menu Tarif"}
                </span>
              </Link>

              <Link className="official-summary-card official-summary-card--link" href="/app/rumah">
                <span className="official-summary-label">Rumah aktif</span>
                <strong className="official-summary-value">
                  {officialSummary.activeHouseholdCount} rumah
                </strong>
                <span className="official-summary-sub">Kelola data warga</span>
              </Link>

              <Link className="official-summary-card official-summary-card--link" href="/app/laporan">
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
                  {officialSummary.overdueHouseholdCount} rumah · {officialSummary.overduePeriodCount} periode
                </span>
              </Link>
            </section>
          )}

          <div className="role-overview-grid">
            <section className="role-overview-group" aria-labelledby="chairman-people-title">
              <h2 id="chairman-people-title">Warga &amp; pengurus</h2>
              <nav aria-label="Kelola warga dan pengurus">
                <Link href="/app/rumah">Rumah dan warga</Link>
                <Link href="/app/pengurus">Jabatan pengurus</Link>
              </nav>
            </section>
            <section className="role-overview-group" aria-labelledby="chairman-report-title">
              <h2 id="chairman-report-title">Laporan</h2>
              <nav aria-label="Laporan RT">
                <Link href="/app/laporan">Laporan &amp; matriks iuran</Link>
                <Link href="/app/aktivitas">Riwayat aktivitas</Link>
              </nav>
            </section>
            <section className="role-overview-group" aria-labelledby="chairman-billing-title">
              <h2 id="chairman-billing-title">Pengaturan iuran</h2>
              <nav aria-label="Pengaturan iuran RT">
                <Link href="/app/tarif">Tarif &amp; tahun tagihan</Link>
                <Link href="/app/penyesuaian">Penyesuaian kewajiban</Link>
                <Link href="/app/pemutihan">Pemutihan iuran</Link>
              </nav>
            </section>
          </div>
        </section>
      ) : (
        <section className="app-card role-overview" aria-labelledby="admin-overview-title">
          <span className="account-badge">{roleNames[principal.role]}</span>
          <h1 id="admin-overview-title">Operasional sistem</h1>
          <p>Pantau kondisi aplikasi, pulihkan akses akun, dan tinjau audit. Transaksi keuangan tetap dikelola pengurus RT.</p>
          <nav className="role-overview-actions" aria-label="Tindakan System Admin">
            <Link className="button button--primary" href="/system/kesehatan">Kesehatan sistem</Link>
            <Link className="button button--secondary" href="/system/akun">Cari dan pulihkan akun</Link>
            <Link className="button button--secondary" href="/app/aktivitas">Riwayat aktivitas</Link>
          </nav>
        </section>
      )}
      <SiteFooter />
    </main>
  );
}
