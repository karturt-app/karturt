import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Home } from "lucide-react";
import { Brand } from "@/components/brand";
import { PortalBottomNav } from "@/components/portal-bottom-nav";
import { SiteFooter } from "@/components/site-footer";
import { ThemeToggle } from "@/components/theme-toggle";
import { UmkmShopDetailView } from "@/components/umkm-shop-detail-view";
import { getDb } from "@/db/client";
import type { Principal } from "@/lib/auth/permissions";
import { getCurrentPrincipal } from "@/lib/auth/principal";
import {
  getPublicUmkmShopBySlug,
  getResidentUmkmShop,
} from "@/lib/umkm/service";

export const dynamic = "force-dynamic";

interface UmkmShopDetailPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: UmkmShopDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  try {
    const shop = await getPublicUmkmShopBySlug(getDb(), slug);
    if (!shop) {
      return { title: "Lapak Tidak Ditemukan · UMKM Warga RT.05" };
    }
    return {
      title: `${shop.name} · UMKM Warga RT.05`,
      description: shop.description,
      alternates: { canonical: `/umkm/${shop.slug}` },
    };
  } catch {
    return { title: "UMKM Warga RT.05" };
  }
}

export default async function UmkmShopDetailPage({
  params,
}: UmkmShopDetailPageProps) {
  const { slug } = await params;
  const database = getDb();
  const shop = await getPublicUmkmShopBySlug(database, slug);

  if (!shop) {
    notFound();
  }

  let principal: Principal | null = null;
  try {
    principal = await getCurrentPrincipal();
  } catch {
    principal = null;
  }

  let isOwner = false;
  if (principal?.role === "resident") {
    try {
      const owned = await getResidentUmkmShop(database, principal);
      isOwner = owned.shop?.id === shop.id;
    } catch {
      isOwner = false;
    }
  }

  const homeHref = principal ? "/app" : "/";
  const homeLabel = principal ? "Portal RT.05" : "Beranda";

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
            href={homeHref}
            className="back-link umkm-topbar-back"
            aria-label={homeLabel}
            title={homeLabel}
          >
            <Home size={16} aria-hidden="true" />
            <span className="back-link-label">{homeLabel}</span>
          </Link>
        </div>
      </header>

      <nav className="portal-back-bar" aria-label="Navigasi kembali">
        <Link href="/umkm" className="portal-back-link">
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Kembali ke UMKM Warga</span>
        </Link>
      </nav>

      <UmkmShopDetailView shop={shop} isOwner={isOwner} />

      <SiteFooter />
      {principal && <PortalBottomNav />}
    </main>
  );
}
