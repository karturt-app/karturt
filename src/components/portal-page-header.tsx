import Link from "next/link";
import { ArrowLeft, Settings } from "lucide-react";
import { Brand } from "@/components/brand";
import { PortalPushBell } from "@/components/portal-push-bell";
import { SignOutButton } from "@/components/sign-out-button";
import { ThemeToggle } from "@/components/theme-toggle";
import type { AppRole } from "@/lib/auth/permissions";

interface PortalPageHeaderProps {
  principalRole: AppRole;
  backHref?: string;
  backLabel?: string;
}

export function PortalPageHeader({
  principalRole,
  backHref,
  backLabel = "Kembali ke Beranda",
}: PortalPageHeaderProps) {
  return (
    <>
      <header className="topbar">
        <Brand compact />
        <div className="topbar-actions">
          <ThemeToggle />
          <PortalPushBell />
          <details className="account-tools">
            <summary aria-label="Pengaturan akun" title="Pengaturan akun">
              <Settings size={16} aria-hidden="true" />
              <span className="account-tools-label">Pengaturan akun</span>
            </summary>
            <nav className="account-tools-links" aria-label="Pengaturan akun">
              {principalRole === "rt_chairman" && (
                <Link href="/app/portal-admin">Kelola Portal RT</Link>
              )}
              {(principalRole === "rt_chairman" ||
                principalRole === "system_admin") && (
                <Link href="/app/aktivitas">Riwayat aktivitas</Link>
              )}
              <Link href="/app/keamanan">Keamanan akun</Link>
            </nav>
          </details>
          <SignOutButton />
        </div>
      </header>
      {backHref && (
        <nav className="portal-back-bar" aria-label="Navigasi kembali">
          <Link href={backHref} className="portal-back-link">
            <ArrowLeft size={16} aria-hidden="true" />
            <span>{backLabel}</span>
          </Link>
        </nav>
      )}
    </>
  );
}
