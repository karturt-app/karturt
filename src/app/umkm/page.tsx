import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Brand } from "@/components/brand";
import { PortalBottomNav } from "@/components/portal-bottom-nav";
import { SiteFooter } from "@/components/site-footer";
import { ThemeToggle } from "@/components/theme-toggle";
import { UmkmCatalogView } from "@/components/umkm-catalog-view";
import { getDb } from "@/db/client";
import type { Principal } from "@/lib/auth/permissions";
import { getCurrentPrincipal } from "@/lib/auth/principal";
import { listPublicUmkmShops } from "@/lib/umkm/service";
import type { UmkmShopDto } from "@/lib/umkm/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "UMKM Warga RT.05",
  description:
    "Katalog usaha, masakan rumahan, kebutuhan harian, dan jasa milik warga RT.05. Lihat harga dan pesan langsung lewat WhatsApp.",
  alternates: { canonical: "/umkm" },
};

export default async function UmkmCatalogPage() {
  let principal: Principal | null = null;
  try {
    principal = await getCurrentPrincipal();
  } catch {
    principal = null;
  }

  let shops: UmkmShopDto[] = [];
  let loadError = false;
  try {
    shops = await listPublicUmkmShops(getDb());
  } catch {
    loadError = true;
  }

  const backHref = principal ? "/app" : "/";
  const backLabel = principal ? "Kembali ke Portal" : "Kembali ke Beranda";

  return (
    <main
      className={
        principal
          ? "page-shell portal-page-shell umkm-page-shell"
          : "page-shell umkm-page-shell"
      }
    >
      <header className="topbar">
        <Brand compact />
        <div className="topbar-actions">
          <ThemeToggle />
          <Link
            href={backHref}
            className="back-link umkm-topbar-back"
            aria-label={backLabel}
            title={backLabel}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span className="back-link-label">{backLabel}</span>
          </Link>
        </div>
      </header>

      <nav className="portal-back-bar" aria-label="Navigasi kembali">
        <Link href={backHref} className="portal-back-link">
          <ArrowLeft size={16} aria-hidden="true" />
          <span>{backLabel}</span>
        </Link>
      </nav>

      <UmkmCatalogView
        shops={shops}
        viewerRole={principal?.role ?? null}
        loadError={loadError}
      />

      <SiteFooter />
      {principal && <PortalBottomNav />}
    </main>
  );
}
