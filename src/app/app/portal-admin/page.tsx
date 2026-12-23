import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  ChairmanPortalAdmin,
  type PortalAdminTab,
} from "@/components/chairman-portal-admin";
import { PortalBottomNav } from "@/components/portal-bottom-nav";
import { PortalPageHeader } from "@/components/portal-page-header";
import { SiteFooter } from "@/components/site-footer";
import { getDb } from "@/db/client";
import {
  getCurrentPrincipal,
  MfaEnrollmentRequiredError,
  UnauthenticatedError,
} from "@/lib/auth/principal";
import { getAuthenticatedPortalSnapshot } from "@/lib/portal/service";
import { listChairmanUmkmShops } from "@/lib/umkm/service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Kelola Portal RT.05",
  alternates: { canonical: "/app/portal-admin" },
  robots: { index: false, follow: false },
};

function resolveInitialTab(rawTab: string | string[] | undefined): PortalAdminTab {
  const value = (Array.isArray(rawTab) ? rawTab[0] : rawTab)?.toLowerCase();
  if (value === "pengumuman" || value === "announcements") {
    return "announcements";
  }
  if (value === "kontak" || value === "contacts") {
    return "contacts";
  }
  if (value === "tautan" || value === "layanan" || value === "links") {
    return "links";
  }
  if (value === "umkm") {
    return "umkm";
  }
  return "settings";
}

export default async function ChairmanPortalAdminPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string | string[] }>;
}) {
  let principal;
  try {
    principal = await getCurrentPrincipal();
  } catch (error) {
    if (error instanceof MfaEnrollmentRequiredError) {
      redirect("/system/2fa/setup");
    }
    if (error instanceof UnauthenticatedError) {
      redirect("/login/pengurus");
    }
    throw error;
  }

  if (principal.role !== "rt_chairman") {
    redirect("/app");
  }

  const resolvedParams = searchParams ? await searchParams : {};
  const initialTab = resolveInitialTab(resolvedParams.tab);
  const db = getDb();
  const [snapshot, umkmShops] = await Promise.all([
    getAuthenticatedPortalSnapshot(db, principal),
    listChairmanUmkmShops(db, principal).catch(() => []),
  ]);

  return (
    <main className="page-shell portal-page-shell">
      <PortalPageHeader
        principalRole={principal.role}
        backHref="/app"
        backLabel="Kembali ke Beranda"
      />
      <ChairmanPortalAdmin
        initialSnapshot={snapshot}
        initialUmkmShops={umkmShops}
        initialTab={initialTab}
      />
      <SiteFooter />
      <PortalBottomNav />
    </main>
  );
}
