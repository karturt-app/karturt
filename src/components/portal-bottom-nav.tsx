"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Cctv, LayoutGrid, Megaphone, WalletCards } from "lucide-react";

const IURAN_PATHS = [
  "/app/iuran",
  "/app/tarif",
  "/app/rumah",
  "/app/laporan",
  "/app/pengurus",
  "/app/penyesuaian",
  "/app/pemutihan",
  "/app/bendahara",
];

const INFO_PATHS = ["/app/info", "/app/lapor", "/app/kontak", "/app/layanan"];

function matchesPrefix(pathname: string, prefixes: string[]): boolean {
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function PortalBottomNav() {
  const pathname = usePathname() ?? "";

  const items = [
    {
      href: "/app",
      label: "Beranda",
      Icon: LayoutGrid,
      active: pathname === "/app",
    },
    {
      href: "/app/iuran",
      label: "Iuran",
      Icon: WalletCards,
      active: matchesPrefix(pathname, IURAN_PATHS),
    },
    {
      href: "/app/cctv",
      label: "CCTV",
      Icon: Cctv,
      active: pathname === "/app/cctv" || pathname.startsWith("/app/cctv/"),
    },
    {
      href: "/app/info",
      label: "Info",
      Icon: Megaphone,
      active: matchesPrefix(pathname, INFO_PATHS),
    },
  ];

  return (
    <nav className="portal-bottom-nav" aria-label="Navigasi utama Portal RT.05">
      <div className="portal-bottom-nav-inner">
        {items.map(({ href, label, Icon, active }) => (
          <Link
            key={href}
            href={href}
            className={`portal-bottom-nav-link${active ? " is-active" : ""}`}
            aria-current={active ? "page" : undefined}
          >
            <Icon size={20} aria-hidden="true" />
            <span className="portal-bottom-nav-label">{label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
