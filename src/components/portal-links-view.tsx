"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  Cctv,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  Globe,
  Info,
  LoaderCircle,
  Lock,
  MonitorPlay,
  Plus,
  RotateCcw,
  Shield,
  X,
} from "lucide-react";
import { getHostnameLabel, isSafeHttpUrl } from "@/lib/portal/format";
import {
  LINK_CATEGORY_LABELS,
  type PortalLinkCategory,
  type PortalLinkDto,
  type PortalLinkIconKey,
} from "@/lib/portal/types";

interface PortalLinksViewProps {
  links: PortalLinkDto[];
  isChairman: boolean;
}

const CATEGORY_ORDER: PortalLinkCategory[] = [
  "layanan",
  "laporan",
  "keamanan",
  "komunitas",
];

function LinkIcon({ iconKey }: { iconKey: PortalLinkIconKey }) {
  switch (iconKey) {
    case "file-text":
      return <FileText size={20} aria-hidden="true" />;
    case "camera":
      return <Cctv size={20} aria-hidden="true" />;
    case "calendar":
      return <Calendar size={20} aria-hidden="true" />;
    case "shield":
      return <Shield size={20} aria-hidden="true" />;
    case "folder":
      return <FolderOpen size={20} aria-hidden="true" />;
    case "external-link":
      return <ExternalLink size={20} aria-hidden="true" />;
    case "globe":
    default:
      return <Globe size={20} aria-hidden="true" />;
  }
}

export function PortalLinksView({ links, isChairman }: PortalLinksViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<
    "all" | PortalLinkCategory
  >("all");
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

  const countsByCategory = useMemo(() => {
    const counts: Record<string, number> = { all: links.length };
    for (const key of CATEGORY_ORDER) {
      counts[key] = 0;
    }
    for (const item of links) {
      counts[item.category] = (counts[item.category] ?? 0) + 1;
    }
    return counts;
  }, [links]);

  const filteredLinks = useMemo(() => {
    if (selectedCategory === "all") return links;
    return links.filter((item) => item.category === selectedCategory);
  }, [links, selectedCategory]);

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
            <Globe size={14} aria-hidden="true" />
            <span>Tautan Warga</span>
          </p>
          <h1 id="portal-links-title">Aplikasi &amp; Tautan Lain</h1>
          <p className="portal-module-subtitle">
            Kumpulan web dan dokumen RT.05 lainnya, mulai dari LPJ kegiatan
            sampai formulir warga.
          </p>
        </div>
        {isChairman && (
          <div className="portal-module-head-actions">
            <Link
              href="/app/portal-admin?tab=tautan"
              className="button button--primary portal-action-btn"
            >
              <Plus size={16} aria-hidden="true" />
              <span>Kelola tautan</span>
            </Link>
          </div>
        )}
      </header>

      <div
        className="portal-filter-bar"
        role="group"
        aria-label="Filter kategori layanan dan tautan"
      >
        <button
          type="button"
          className={`portal-filter-pill${
            selectedCategory === "all" ? " is-active" : ""
          }`}
          aria-pressed={selectedCategory === "all"}
          onClick={() => setSelectedCategory("all")}
        >
          <span>Semua</span>
          <span className="portal-pill-count">{countsByCategory.all}</span>
        </button>
        {CATEGORY_ORDER.map((category) => (
          <button
            key={category}
            type="button"
            className={`portal-filter-pill${
              selectedCategory === category ? " is-active" : ""
            }`}
            aria-pressed={selectedCategory === category}
            onClick={() => setSelectedCategory(category)}
          >
            <span>{LINK_CATEGORY_LABELS[category]}</span>
            <span className="portal-pill-count">
              {countsByCategory[category] ?? 0}
            </span>
          </button>
        ))}
      </div>

      {filteredLinks.length > 0 ? (
        <div className="portal-links-grid">
          {filteredLinks.map((link) => {
            const categoryLabel =
              LINK_CATEGORY_LABELS[link.category] ?? link.category;
            const safeUrl = isSafeHttpUrl(link.url) ? link.url : null;

            return (
              <article key={link.id} className="portal-link-card">
                <div className="portal-link-head">
                  <div className="portal-link-icon" aria-hidden="true">
                    <LinkIcon iconKey={link.iconKey} />
                  </div>
                  <div className="portal-card-meta">
                    <span
                      className={`portal-badge portal-badge--cat-${link.category}`}
                    >
                      {categoryLabel}
                    </span>
                    <span className="portal-badge is-visibility">
                      {link.isPublic ? (
                        <>
                          <Eye size={13} aria-hidden="true" />
                          <span>Publik</span>
                        </>
                      ) : (
                        <>
                          <Lock size={13} aria-hidden="true" />
                          <span>Khusus warga</span>
                        </>
                      )}
                    </span>
                  </div>
                </div>

                <h2 className="portal-link-title">{link.title}</h2>
                <p className="portal-link-desc">{link.description}</p>
                {safeUrl && (
                  <p className="portal-link-host">
                    {getHostnameLabel(safeUrl)}
                  </p>
                )}

                {safeUrl && (
                  <div className="portal-link-actions">
                    {link.openMode === "embed" ? (
                      <>
                        <button
                          type="button"
                          className="button button--primary portal-inline-btn"
                          onClick={() => {
                            setLoadedEmbedUrl(null);
                            setActiveEmbedLink(link);
                          }}
                        >
                          <MonitorPlay size={16} aria-hidden="true" />
                          <span>Buka di sini</span>
                        </button>
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="button button--secondary portal-inline-btn"
                        >
                          <ExternalLink size={16} aria-hidden="true" />
                          <span>Tab baru</span>
                        </a>
                      </>
                    ) : (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="button button--primary portal-inline-btn"
                      >
                        <ExternalLink size={16} aria-hidden="true" />
                        <span>Buka layanan</span>
                      </a>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : links.length === 0 ? (
        <div className="portal-empty-state">
          <div className="portal-empty-icon" aria-hidden="true">
            <Globe size={28} />
          </div>
          <h2>Belum ada tautan yang ditambahkan</h2>
          <p>
            Link laporan kegiatan, formulir, atau web RT lain akan muncul di
            sini setelah diisi Ketua RT.
          </p>
          {isChairman && (
            <Link
              href="/app/portal-admin?tab=tautan"
              className="button button--primary portal-action-btn"
            >
              <Plus size={17} aria-hidden="true" />
              <span>Tambah tautan pertama</span>
            </Link>
          )}
        </div>
      ) : (
        <div className="portal-empty-state">
          <div className="portal-empty-icon" aria-hidden="true">
            <Globe size={28} />
          </div>
          <h2>Belum ada layanan pada kategori ini</h2>
          <p>
            Pilih kategori lain atau tampilkan semua tautan layanan RT.05.
          </p>
          <button
            type="button"
            className="button button--secondary portal-action-btn"
            onClick={() => setSelectedCategory("all")}
          >
            <RotateCcw size={16} aria-hidden="true" />
            <span>Tampilkan semua tautan</span>
          </button>
        </div>
      )}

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
