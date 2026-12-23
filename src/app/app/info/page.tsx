import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PortalBottomNav } from "@/components/portal-bottom-nav";
import { PortalInfoView } from "@/components/portal-info-view";
import { PortalPageHeader } from "@/components/portal-page-header";
import { SiteFooter } from "@/components/site-footer";
import { getDb } from "@/db/client";
import {
  getCurrentPrincipal,
  MfaEnrollmentRequiredError,
  UnauthenticatedError,
} from "@/lib/auth/principal";
import { getAuthenticatedPortalSnapshot } from "@/lib/portal/service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pengumuman & Info RT.05",
  alternates: { canonical: "/app/info" },
  robots: { index: false, follow: false },
};

export default async function PortalInfoPage() {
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

  const snapshot = await getAuthenticatedPortalSnapshot(getDb(), principal);

  return (
    <main className="page-shell portal-page-shell">
      <PortalPageHeader
        principalRole={principal.role}
        backHref="/app"
        backLabel="Kembali ke Beranda"
      />
      <PortalInfoView
        announcements={snapshot.announcements}
        isChairman={principal.role === "rt_chairman"}
      />
      <SiteFooter />
      <PortalBottomNav />
    </main>
  );
}
