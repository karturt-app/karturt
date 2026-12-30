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
        <span className="brand-mark">05</span>
      </Link>
      <div className="brand-stack">
        <Link className={`brand${compact ? " brand--compact" : ""}`} href="/" aria-label="Portal RT.05, beranda">
          <span className="brand-copy">
            <span className="brand-name">Portal RT.05</span>
            {!compact && <span className="brand-caption">RT.05 RW.04 · Jrebeng Wetan</span>}
          </span>
        </Link>
        <VersionBadge />
      </div>
    </div>
  );
}
