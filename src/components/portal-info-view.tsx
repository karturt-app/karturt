"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Calendar,
  Eye,
  Lock,
  Megaphone,
  Pin,
  Plus,
  RotateCcw,
} from "lucide-react";
import { formatPortalDateTime } from "@/lib/portal/format";
import {
  ANNOUNCEMENT_CATEGORY_LABELS,
  type PortalAnnouncementCategory,
  type PortalAnnouncementDto,
} from "@/lib/portal/types";

interface PortalInfoViewProps {
  announcements: PortalAnnouncementDto[];
  isChairman: boolean;
}

const CATEGORY_ORDER: PortalAnnouncementCategory[] = [
  "umum",
  "ronda",
  "kerja_bakti",
  "darurat",
  "keuangan",
];

export function PortalInfoView({
  announcements,
  isChairman,
}: PortalInfoViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<
    "all" | PortalAnnouncementCategory
  >("all");

  const countsByCategory = useMemo(() => {
    const counts: Record<string, number> = { all: announcements.length };
    for (const key of CATEGORY_ORDER) {
      counts[key] = 0;
    }
    for (const item of announcements) {
      counts[item.category] = (counts[item.category] ?? 0) + 1;
    }
    return counts;
  }, [announcements]);

  const filteredAnnouncements = useMemo(() => {
    if (selectedCategory === "all") return announcements;
    return announcements.filter((item) => item.category === selectedCategory);
  }, [announcements, selectedCategory]);

  return (
    <section
      className="portal-module-shell"
      aria-labelledby="portal-info-title"
    >
      <header className="portal-module-head">
        <div className="portal-module-head-copy">
          <p className="eyebrow portal-eyebrow">
            <Megaphone size={14} aria-hidden="true" />
            <span>Kabar Warga</span>
          </p>
          <h1 id="portal-info-title">Pengumuman &amp; Info RT.05</h1>
          <p className="portal-module-subtitle">
            Info terbaru dari pengurus, jadwal ronda, kerja bakti, dan catatan
            penting RT.05.
          </p>
        </div>
        {isChairman && (
          <div className="portal-module-head-actions">
            <Link
              href="/app/portal-admin?tab=pengumuman"
              className="button button--primary portal-action-btn"
            >
              <Plus size={16} aria-hidden="true" />
              <span>Kelola pengumuman</span>
            </Link>
          </div>
        )}
      </header>

      <div
        className="portal-filter-bar"
        role="group"
        aria-label="Filter kategori pengumuman"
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
            <span>{ANNOUNCEMENT_CATEGORY_LABELS[category]}</span>
            <span className="portal-pill-count">
              {countsByCategory[category] ?? 0}
            </span>
          </button>
        ))}
      </div>

      {filteredAnnouncements.length > 0 ? (
        <div className="portal-info-list">
          {filteredAnnouncements.map((item) => {
            const categoryLabel =
              ANNOUNCEMENT_CATEGORY_LABELS[item.category] ?? item.category;
            const dateLabel = formatPortalDateTime(
              item.updatedAt || item.createdAt,
            );

            return (
              <article
                key={item.id}
                className={`portal-info-card${
                  item.isPinned ? " is-pinned" : ""
                }${item.category === "darurat" ? " is-urgent" : ""}`}
              >
                <div className="portal-card-meta">
                  <span
                    className={`portal-badge portal-badge--cat-${item.category}`}
                  >
                    {categoryLabel}
                  </span>
                  {item.isPinned && (
                    <span className="portal-badge is-pinned">
                      <Pin size={13} aria-hidden="true" />
                      <span>Disematkan</span>
                    </span>
                  )}
                  <span className="portal-badge is-visibility">
                    {item.isPublic ? (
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

                <h2 className="portal-info-title">{item.title}</h2>

                {item.eventDate && (
                  <p className="portal-event-date">
                    <Calendar size={14} aria-hidden="true" />
                    <span>Jadwal: {item.eventDate}</span>
                  </p>
                )}

                <p className="portal-info-body">{item.body}</p>

                {dateLabel && (
                  <div className="portal-card-footer">
                    <time dateTime={item.updatedAt || item.createdAt}>
                      Diperbarui {dateLabel}
                    </time>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : announcements.length === 0 ? (
        <div className="portal-empty-state">
          <div className="portal-empty-icon" aria-hidden="true">
            <Megaphone size={28} />
          </div>
          <h2>Belum ada pengumuman baru</h2>
          <p>
            Kalau Ketua RT bagikan info, jadwal ronda, atau agenda kerja bakti,
            langsung muncul di sini.
          </p>
          {isChairman && (
            <Link
              href="/app/portal-admin?tab=pengumuman"
              className="button button--primary portal-action-btn"
            >
              <Plus size={17} aria-hidden="true" />
              <span>Tulis pengumuman pertama</span>
            </Link>
          )}
        </div>
      ) : (
        <div className="portal-empty-state">
          <div className="portal-empty-icon" aria-hidden="true">
            <Megaphone size={28} />
          </div>
          <h2>Belum ada pengumuman di kategori ini</h2>
          <p>
            Coba pilih kategori lain atau tampilkan semua pengumuman yang
            tersedia.
          </p>
          <button
            type="button"
            className="button button--secondary portal-action-btn"
            onClick={() => setSelectedCategory("all")}
          >
            <RotateCcw size={16} aria-hidden="true" />
            <span>Tampilkan semua pengumuman</span>
          </button>
        </div>
      )}
    </section>
  );
}
