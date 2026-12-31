"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ExternalLink,
  FolderOpen,
  Info,
  LoaderCircle,
  Plus,
  X,
} from "lucide-react";
import { PortalLinkFolders } from "@/components/portal-link-folders";
import { getHostnameLabel, isSafeHttpUrl } from "@/lib/portal/format";
import type { PortalLinkDto } from "@/lib/portal/types";

interface PortalLinksViewProps {
  links: PortalLinkDto[];
  isChairman: boolean;
}

export function PortalLinksView({ links, isChairman }: PortalLinksViewProps) {
  const [activeEmbedLink, setActiveEmbedLink] = useState<PortalLinkDto | null>(
    null,
  );
  const [loadedEmbedUrl, setLoadedEmbedUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!activeEmbedLink) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setActiveEmbedLink(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeEmbedLink]);

  const isEmbedLoading =
    Boolean(activeEmbedLink) && loadedEmbedUrl !== activeEmbedLink?.url;

  return (
    <section
      className="portal-module-shell"
      aria-labelledby="portal-links-title"
    >
      <header className="portal-module-head">
        <div className="portal-module-head-copy">
          <p className="eyebrow portal-eyebrow">
            <FolderOpen size={14} aria-hidden="true" />
            <span>Arsip &amp; Tautan Warga</span>
          </p>
          <h1 id="portal-links-title">Folder Laporan &amp; Kegiatan RT</h1>
          <p className="portal-module-subtitle">
            Pilih folder untuk membuka laporan kegiatan, dokumen warga, dan
            tautan RT.05 lainnya.
          </p>
        </div>
        {isChairman && (
          <div className="portal-module-head-actions">
            <Link
              href="/app/portal-admin?tab=tautan"
              className="button button--primary portal-action-btn"
            >
              <Plus size={16} aria-hidden="true" />
              <span>Kelola folder &amp; file</span>
            </Link>
          </div>
        )}
      </header>

      <PortalLinkFolders
        links={links}
        showVisibilityBadge
        onOpenEmbed={(item) => {
          setLoadedEmbedUrl(null);
          setActiveEmbedLink(item);
        }}
      />

      {activeEmbedLink && isSafeHttpUrl(activeEmbedLink.url) && (
        <div
          className="portal-embed-modal-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setActiveEmbedLink(null);
            }
          }}
        >
          <div
            className="portal-embed-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="portal-embed-modal-title"
          >
            <header className="portal-embed-modal-head">
              <div className="portal-embed-modal-copy">
                <h2 id="portal-embed-modal-title">{activeEmbedLink.title}</h2>
                <p>{getHostnameLabel(activeEmbedLink.url)}</p>
              </div>
              <div className="portal-embed-modal-actions">
                <a
                  href={activeEmbedLink.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="button button--secondary portal-inline-btn"
                >
                  <ExternalLink size={15} aria-hidden="true" />
                  <span>Buka di tab baru</span>
                </a>
                <button
                  type="button"
                  className="portal-modal-close"
                  aria-label="Tutup pratinjau"
                  onClick={() => setActiveEmbedLink(null)}
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>
            </header>

            <div className="portal-embed-modal-body">
              {isEmbedLoading && (
                <div
                  className="portal-cctv-loading"
                  role="status"
                  aria-live="polite"
                >
                  <LoaderCircle
                    size={22}
                    className="spinner"
                    aria-hidden="true"
                  />
                  <span>Memuat halaman layanan...</span>
                </div>
              )}
              <iframe
                key={activeEmbedLink.url}
                title={activeEmbedLink.title}
                src={activeEmbedLink.url}
                className="portal-embed-frame"
                allowFullScreen
                referrerPolicy="no-referrer"
                onLoad={() => setLoadedEmbedUrl(activeEmbedLink.url)}
              />
            </div>

            <footer className="portal-embed-modal-foot">
              <Info size={15} aria-hidden="true" />
              <span>
                Kalau halamannya kosong di kotak ini, ketuk Buka di tab baru di
                kanan atas.
              </span>
            </footer>
          </div>
        </div>
      )}
    </section>
  );
}
