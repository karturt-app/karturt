import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PortalBottomNav } from "@/components/portal-bottom-nav";
import { PortalPageHeader } from "@/components/portal-page-header";
import { PortalReportsView } from "@/components/portal-reports-view";
import { SiteFooter } from "@/components/site-footer";
import { getDb } from "@/db/client";
import {
  getCurrentPrincipal,
  MfaEnrollmentRequiredError,
  UnauthenticatedError,
} from "@/lib/auth/principal";
import { getResidentProfile } from "@/lib/billing/resident-profile";
import {
  DEFAULT_CCTV_URL,
  getAuthenticatedPortalSnapshot,
} from "@/lib/portal/service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Laporan Warga RT.05",
  alternates: { canonical: "/app/lapor" },
  robots: { index: false, follow: false },
};

export default async function PortalReportsPage({
  searchParams,
}: {
  searchParams?: Promise<{ camera?: string | string[] }>;
}) {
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

  const db = getDb();
  const [snapshot, profile] = await Promise.all([
    getAuthenticatedPortalSnapshot(db, principal),
    principal.role === "resident" ? getResidentProfile(db, principal) : Promise.resolve(null),
  ]);

  const resolvedParams = searchParams ? await searchParams : {};
  const initialCameraId = Array.isArray(resolvedParams.camera)
    ? resolvedParams.camera[0] ?? null
    : resolvedParams.camera ?? null;

  const isOfficial =
    principal.role === "rt_chairman" ||
    principal.role === "treasurer" ||
    principal.role === "system_admin";

  const defaultReporterName = profile?.name ?? (principal.role === "rt_chairman" ? "Ketua RT.05" : principal.role === "treasurer" ? "Bendahara RT.05" : "");
  const defaultLocation = profile ? `Sekitar Rumah ${profile.houseNumber}` : "";

  return (
    <main className="page-shell portal-page-shell">
      <PortalPageHeader
        principalRole={principal.role}
        backHref="/app"
        backLabel="Kembali ke Portal RT.05"
      />
      <PortalReportsView
        defaultReporterName={defaultReporterName}
        defaultLocation={defaultLocation}
        initialCameraId={initialCameraId}
        cctvBaseUrl={snapshot.settings.cctvUrl || DEFAULT_CCTV_URL}
        isOfficial={isOfficial}
      />
      <SiteFooter />
      <PortalBottomNav />
    </main>
  );
}
