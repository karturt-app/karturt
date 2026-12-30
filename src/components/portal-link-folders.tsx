"use client";

import { useMemo, useState } from "react";
import {
  Calendar,
  Cctv,
  ChevronDown,
  ExternalLink,
  Eye,
  FileText,
  Folder,
  FolderOpen,
  Globe,
  Lock,
  MonitorPlay,
  Shield,
  X,
} from "lucide-react";
import { getHostnameLabel, isSafeHttpUrl } from "@/lib/portal/format";
import {
  DEFAULT_LINK_FOLDERS,
  type PortalLinkDto,
  type PortalLinkIconKey,
} from "@/lib/portal/types";

interface PortalLinkFoldersProps {
  links: PortalLinkDto[];
  showVisibilityBadge?: boolean;
  onOpenEmbed?: (link: PortalLinkDto) => void;
}

interface LinkFolderGroup {
  key: string;
  name: string;
  description: string;
  items: PortalLinkDto[];
}

function FileItemIcon({ iconKey }: { iconKey: PortalLinkIconKey }) {
  switch (iconKey) {
    case "file-text":
      return <FileText size={18} aria-hidden="true" />;
    case "camera":
      return <Cctv size={18} aria-hidden="true" />;
    case "calendar":
      return <Calendar size={18} aria-hidden="true" />;
    case "shield":
      return <Shield size={18} aria-hidden="true" />;
    case "folder":
      return <FolderOpen size={18} aria-hidden="true" />;
    case "external-link":
      return <ExternalLink size={18} aria-hidden="true" />;
    case "globe":
    default:
      return <Globe size={18} aria-hidden="true" />;
  }
}

function inferFolderName(link: PortalLinkDto): string | null {
  const explicit = link.folderName?.trim();
  if (explicit) return explicit;
  const hay = `${link.title} ${link.description}`.toLowerCase();
  if (hay.includes("agustusan") || hay.includes("hut ri") || hay.includes("17 agustus")) {
    return "Agustusan";
  }
  if (hay.includes("idul adha") || hay.includes("qurban") || hay.includes("kurban")) {
    return "Idul Adha";
  }
  return null;
}

export function PortalLinkFolders({
  links,
  showVisibilityBadge = false,
  onOpenEmbed,
}: PortalLinkFoldersProps) {
  const folders = useMemo<LinkFolderGroup[]>(() => {
    const map = new Map<string, LinkFolderGroup>();

    for (const preset of DEFAULT_LINK_FOLDERS) {
      map.set(preset.name.toLowerCase(), {
        key: preset.name.toLowerCase(),
        name: preset.name,
        description: preset.description,
        items: [],
      });
    }

    const uncategorized: PortalLinkDto[] = [];

    for (const link of links) {
      const folderName = inferFolderName(link);
      if (!folderName) {
        uncategorized.push(link);
        continue;
      }
      const key = folderName.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.items.push(link);
      } else {
        map.set(key, {
          key,
          name: folderName,
          description: `Kumpulan dokumen dan tautan folder ${folderName}.`,
          items: [link],
        });
      }
    }

    if (uncategorized.length > 0) {
      map.set("arsip-lainnya", {
        key: "arsip-lainnya",
        name: "Arsip Lainnya",
        description: "Tautan layanan dan dokumen umum RT.05.",
        items: uncategorized,
      });
    }

    return Array.from(map.values());
  }, [links]);

  const [openFolderKey, setOpenFolderKey] = useState<string | null>(null);
  const activeFolder = useMemo(
    () => folders.find((folder) => folder.key === openFolderKey) ?? null,
    [folders, openFolderKey],
  );

  return (
    <div className="portal-folders-shell">
      <div className="portal-folders-grid" role="group" aria-label="Daftar folder dokumen RT.05">
        {folders.map((folder) => {
          const isOpen = openFolderKey === folder.key;
          const fileCount = folder.items.length;

          return (
            <button
              key={folder.key}
              type="button"
              className={`portal-folder-card${isOpen ? " is-open" : ""}`}
              aria-expanded={isOpen}
              aria-controls={`portal-folder-panel-${folder.key}`}
              onClick={() =>
                setOpenFolderKey((current) =>
                  current === folder.key ? null : folder.key,
                )
              }
            >
              <div className="portal-folder-top">
                <span className="portal-folder-icon" aria-hidden="true">
                  {isOpen ? <FolderOpen size={20} /> : <Folder size={20} />}
                </span>
                <span
                  className={`portal-folder-count${fileCount > 0 ? " has-files" : ""}`}
                >
                  {fileCount} file
                </span>
              </div>

              <div className="portal-folder-copy">
                <strong>{folder.name}</strong>
                <span>{folder.description}</span>
              </div>

              <div className="portal-folder-foot">
                <span>{isOpen ? "Tutup folder" : "Buka folder"}</span>
                <ChevronDown
                  size={15}
                  className={`portal-folder-chevron${isOpen ? " is-open" : ""}`}
                  aria-hidden="true"
                />
              </div>
            </button>
          );
        })}
      </div>

      {activeFolder && (
        <div
          id={`portal-folder-panel-${activeFolder.key}`}
          className="portal-folder-panel"
          role="region"
          aria-label={`Isi folder ${activeFolder.name}`}
        >
          <div className="portal-folder-panel-head">
            <div className="portal-folder-panel-title">
              <span className="portal-folder-icon is-small" aria-hidden="true">
                <FolderOpen size={17} />
              </span>
              <div>
                <h3>Folder {activeFolder.name}</h3>
                <p>
                  {activeFolder.items.length === 0
                    ? "Belum ada file tersimpan"
                    : `${activeFolder.items.length} file tersedia`}
                </p>
              </div>
            </div>
            <button
              type="button"
              className="portal-folder-close-btn"
              aria-label={`Tutup folder ${activeFolder.name}`}
              onClick={() => setOpenFolderKey(null)}
            >
              <X size={16} aria-hidden="true" />
              <span>Tutup</span>
            </button>
          </div>

          {activeFolder.items.length > 0 ? (
            <div className="portal-folder-file-list">
              {activeFolder.items.map((item) => {
                const safeUrl = isSafeHttpUrl(item.url) ? item.url : null;
                return (
                  <article key={item.id} className="portal-folder-file-row">
                    <div className="portal-folder-file-main">
                      <span className="portal-folder-file-icon" aria-hidden="true">
                        <FileItemIcon iconKey={item.iconKey} />
                      </span>
                      <div className="portal-folder-file-copy">
                        <div className="portal-folder-file-title-row">
                          <strong>{item.title}</strong>
                          {showVisibilityBadge && (
                            <span className="portal-badge is-visibility">
                              {item.isPublic ? (
                                <>
                                  <Eye size={12} aria-hidden="true" />
                                  <span>Publik</span>
                                </>
                              ) : (
                                <>
                                  <Lock size={12} aria-hidden="true" />
                                  <span>Khusus warga</span>
                                </>
                              )}
                            </span>
                          )}
                        </div>
                        <p>{item.description}</p>
                        {safeUrl && (
                          <span className="portal-link-host">
                            {getHostnameLabel(safeUrl)}
                          </span>
                        )}
                      </div>
                    </div>

                    {safeUrl && (
                      <div className="portal-folder-file-actions">
                        {item.openMode === "embed" && onOpenEmbed ? (
                          <>
                            <button
                              type="button"
                              className="button button--primary portal-inline-btn"
                              onClick={() => onOpenEmbed(item)}
                            >
                              <MonitorPlay size={15} aria-hidden="true" />
                              <span>Buka di sini</span>
                            </button>
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="button button--secondary portal-inline-btn"
                            >
                              <ExternalLink size={15} aria-hidden="true" />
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
                            <ExternalLink size={15} aria-hidden="true" />
                            <span>Buka file</span>
                          </a>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="portal-folder-empty">
              <FileText size={20} aria-hidden="true" />
              <div>
                <strong>Folder {activeFolder.name} masih kosong</strong>
                <p>
                  File laporan atau dokumen kegiatan {activeFolder.name} akan
                  muncul di sini setelah ditambahkan pengurus RT.
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
