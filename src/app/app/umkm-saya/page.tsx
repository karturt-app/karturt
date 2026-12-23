import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ShieldCheck, Store } from "lucide-react";
import { PortalBottomNav } from "@/components/portal-bottom-nav";
import { PortalPageHeader } from "@/components/portal-page-header";
import { ResidentUmkmManager } from "@/components/resident-umkm-manager";
import { SiteFooter } from "@/components/site-footer";
import { getDb } from "@/db/client";
import {
  getCurrentPrincipal,
  MfaEnrollmentRequiredError,
  UnauthenticatedError,
} from "@/lib/auth/principal";
import { getResidentUmkmShop } from "@/lib/umkm/service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Kelola Lapak UMKM Saya · Portal RT.05",
  alternates: { canonical: "/app/umkm-saya" },
  robots: { index: false, follow: false },
};

export default async function ResidentUmkmPage() {
  let principal;
  try {
    principal = await getCurrentPrincipal();
  } catch (error) {
    if (error instanceof MfaEnrollmentRequiredError) {
      redirect("/system/2fa/setup");
    }
    if (error instanceof UnauthenticatedError) {
      redirect("/login/warga");
    }
    throw error;
  }

  if (principal.role !== "resident") {
    return (
      <main className="page-shell portal-page-shell umkm-page-shell">
        <PortalPageHeader
          principalRole={principal.role}
          backHref="/app"
          backLabel="Kembali ke Portal RT.05"
        />

        <section
          className="portal-empty-state umkm-role-notice"
          aria-labelledby="umkm-role-notice-title"
        >
          <div className="portal-empty-icon" aria-hidden="true">
            <Store size={28} />
          </div>
          <h1 id="umkm-role-notice-title">
            Kelola Lapak Khusus Akun Warga Rumah
          </h1>
          <p>
            Lapak UMKM dibuka dan diisi langsung dari akun warga masing-masing
            rumah. Dari akun pengurus, kamu tetap bisa melihat katalog usaha
            warga yang aktif.
          </p>
          <div className="umkm-role-notice-actions">
            <Link href="/umkm" className="button button--primary">
              <Store size={16} aria-hidden="true" />
              <span>Lihat Katalog UMKM Warga</span>
            </Link>
            {principal.role === "rt_chairman" && (
              <Link
                href="/app/portal-admin?tab=umkm"
                className="button button--secondary"
              >
                <ShieldCheck size={16} aria-hidden="true" />
                <span>Moderasi Lapak di Portal Admin</span>
              </Link>
            )}
            <Link href="/app" className="button button--secondary">
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Kembali ke Portal RT.05</span>
            </Link>
          </div>
        </section>

        <SiteFooter />
        <PortalBottomNav />
      </main>
    );
  }

  const { shop, houseLabel } = await getResidentUmkmShop(getDb(), principal);

  return (
    <main className="page-shell portal-page-shell umkm-page-shell">
      <PortalPageHeader
        principalRole={principal.role}
        backHref="/app"
        backLabel="Kembali ke Portal RT.05"
      />
      <ResidentUmkmManager initialShop={shop} houseLabel={houseLabel} />
      <SiteFooter />
      <PortalBottomNav />
    </main>
  );
}
