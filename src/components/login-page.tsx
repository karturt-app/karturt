import Link from "next/link";
import { ArrowLeft, CheckCircle2, LockKeyhole, ShieldCheck } from "lucide-react";
import { Brand } from "@/components/brand";
import { LoginForm, type LoginKind } from "@/components/login-form";
import { OfficialPinRecoveryForm } from "@/components/official-pin-recovery-form";
import { SessionCheckNotice } from "@/components/session-check-notice";
import { SiteFooter } from "@/components/site-footer";
import { ThemeToggle } from "@/components/theme-toggle";
import { OWNER_RECOVERY_ORIGIN } from "@/lib/auth/owner-recovery-origin";

const details: Record<LoginKind, { title: string; eyebrow: string; description: string; icon: typeof CheckCircle2 }> = {
  resident: {
    title: "Masuk akun warga",
    eyebrow: "Warga RT.05",
    description: "Masukkan nomor rumah dan PIN dari pengurus RT buat cek iuran, pantau CCTV, dan baca kabar warga.",
    icon: CheckCircle2,
  },
  official: {
    title: "Masuk pengurus RT",
    eyebrow: "Bendahara & Ketua RT",
    description: "Pakai username dan PIN 6 digit pengurus untuk kelola iuran, laporan kas, dan isi portal.",
    icon: ShieldCheck,
  },
  system_admin: {
    title: "Pemulihan sistem",
    eyebrow: "Konsol System Admin",
    description: "Akses ini khusus pemulihan teknis dan dilindungi verifikasi dua langkah.",
    icon: LockKeyhole,
  },
};

const retryPaths: Record<LoginKind, string> = {
  resident: "/login/warga",
  official: "/login/pengurus",
  system_admin: "/system/login",
};

export function LoginPage({ kind, sessionCheckUnavailable = false }: { kind: LoginKind; sessionCheckUnavailable?: boolean }) {
  const item = details[kind];
  const Icon = item.icon;

  return (
    <main className="page-shell login-shell">
      <header className="topbar">
        <Brand compact />
        <div className="topbar-actions">
          <ThemeToggle />
          <Link className="back-link" href="/" aria-label="Kembali ke beranda">
            <ArrowLeft size={17} aria-hidden="true" />
            <span className="back-link-label">Beranda</span>
          </Link>
        </div>
      </header>

      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link href="/">Beranda</Link><span aria-hidden="true">/</span><span>{item.eyebrow}</span>
      </nav>

      <section className="login-grid" aria-labelledby="login-title">
        <div className="login-intro">
          <p className="eyebrow"><Icon size={16} aria-hidden="true" />{item.eyebrow}</p>
          <h1 id="login-title">{item.title}</h1>
          <p className="intro-copy">{item.description}</p>
          {!sessionCheckUnavailable && <div className="trust-note">
            <span className="trust-dot" aria-hidden="true" />
            <span>Masuk aman dengan sesi pribadi</span>
          </div>}
        </div>

        {sessionCheckUnavailable ? (
          <SessionCheckNotice retryHref={retryPaths[kind]} />
        ) : (
          <div className="login-card">
            <div className="login-card-heading">
              <div>
                <span className="step-label">Masuk Portal RT.05</span>
                <h2>Isi data akun</h2>
              </div>
              <span className="card-seal" aria-hidden="true"><LockKeyhole size={18} /></span>
            </div>
            <LoginForm kind={kind} />
            {kind === "resident" && <p className="help-line">Lupa PIN? Chat Ketua RT atau Bendahara biar dibantu reset.</p>}
            {kind === "official" && <OfficialPinRecoveryForm />}
            {kind === "system_admin" && (
              <>
                <p className="help-line">System Admin tidak dapat memverifikasi atau mencatat pembayaran.</p>
                <p className="help-line">Tidak dapat memakai autentikator? <a href={`${OWNER_RECOVERY_ORIGIN}/system/recovery`}>Buka pemulihan pemilik melalui Vercel</a>.</p>
              </>
            )}
          </div>
        )}
      </section>

      {kind !== "system_admin" && (
        <div className="alternate-login">
          {kind === "resident" ? (
            <p>Pengurus RT? <Link href="/login/pengurus">Masuk lewat akun pengurus <span aria-hidden="true">→</span></Link></p>
          ) : (
            <p>Warga? <Link href="/login/warga">Kembali ke masuk warga <span aria-hidden="true">→</span></Link></p>
          )}
        </div>
      )}

      <SiteFooter />
    </main>
  );
}
