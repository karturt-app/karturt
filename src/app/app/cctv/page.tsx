import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PortalBottomNav } from "@/components/portal-bottom-nav";
import { PortalCctvView } from "@/components/portal-cctv-view";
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
  title: "CCTV RT.05",
  alternates: { canonical: "/app/cctv" },
  robots: { index: false, follow: false },
};

export default async function PortalCctvPage() {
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

  const isOfficial =
    principal.role === "rt_chairman" ||
    principal.role === "treasurer" ||
    principal.role === "system_admin";

  return (
    <main className="page-shell portal-page-shell">
      <PortalPageHeader
        principalRole={principal.role}
        backHref="/app"
        backLabel="Kembali ke Beranda"
      />
      <PortalCctvView
        settings={snapshot.settings}
        isChairman={principal.role === "rt_chairman"}
        isOfficial={isOfficial}
      />
      <SiteFooter />
      <PortalBottomNav />
    </main>
  );
}
