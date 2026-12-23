import Link from "next/link";
import { VersionBadge } from "@/components/version-badge";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`brand-cluster${compact ? " brand-cluster--compact" : ""}`}>
      <Link
        className={`brand-mark-link${compact ? " brand--compact" : ""}`}
        href="/"
        tabIndex={-1}
        aria-hidden="true"
      >
        <span className="brand-mark">K</span>
      </Link>
      <div className="brand-stack">
        <Link className={`brand${compact ? " brand--compact" : ""}`} href="/" aria-label="KartuRT, beranda">
          <span className="brand-copy">
            <span className="brand-name">KartuRT</span>
            {!compact && <span className="brand-caption">Administrasi warga, lebih jelas.</span>}
          </span>
        </Link>
        <VersionBadge />
      </div>
    </div>
  );
}
