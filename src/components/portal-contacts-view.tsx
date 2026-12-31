"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Eye,
  Lock,
  MessageCircle,
  Phone,
  Plus,
  RotateCcw,
} from "lucide-react";
import { normalizeTelHref, normalizeWhatsAppHref } from "@/lib/portal/format";
import {
  CONTACT_CATEGORY_LABELS,
  type PortalContactCategory,
  type PortalContactDto,
} from "@/lib/portal/types";

interface PortalContactsViewProps {
  contacts: PortalContactDto[];
  isChairman: boolean;
}

const CATEGORY_ORDER: PortalContactCategory[] = [
  "pengurus",
  "keamanan",
  "darurat",
  "layanan",
];

export function PortalContactsView({
  contacts,
  isChairman,
}: PortalContactsViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<
    "all" | PortalContactCategory
  >("all");

  const countsByCategory = useMemo(() => {
    const counts: Record<string, number> = { all: contacts.length };
    for (const key of CATEGORY_ORDER) {
      counts[key] = 0;
    }
    for (const item of contacts) {
      counts[item.category] = (counts[item.category] ?? 0) + 1;
    }
    return counts;
  }, [contacts]);

  const filteredContacts = useMemo(() => {
    if (selectedCategory === "all") return contacts;
    return contacts.filter((item) => item.category === selectedCategory);
  }, [contacts, selectedCategory]);

  return (
    <section
      className="portal-module-shell"
      aria-labelledby="portal-contacts-title"
    >
      <header className="portal-module-head">
        <div className="portal-module-head-copy">
          <p className="eyebrow portal-eyebrow">
            <Phone size={14} aria-hidden="true" />
            <span>Nomor Cepat</span>
          </p>
          <h1 id="portal-contacts-title">Kontak Penting RT.05</h1>
          <p className="portal-module-subtitle">
            Mau hubungi pengurus atau nomor darurat? Tinggal ketuk Telepon atau
            WhatsApp.
          </p>
        </div>
        {isChairman && (
          <div className="portal-module-head-actions">
            <Link
              href="/app/portal-admin?tab=kontak"
              className="button button--primary portal-action-btn"
            >
              <Plus size={16} aria-hidden="true" />
              <span>Kelola kontak</span>
            </Link>
          </div>
        )}
      </header>

      <div
        className="portal-filter-bar"
        role="group"
        aria-label="Filter kategori kontak"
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
        {CATEGORY_ORDER.filter(
          (category) =>
            category !== "keamanan" || (countsByCategory[category] ?? 0) > 0,
        ).map((category) => (
          <button
            key={category}
            type="button"
            className={`portal-filter-pill${
              selectedCategory === category ? " is-active" : ""
            }`}
            aria-pressed={selectedCategory === category}
            onClick={() => setSelectedCategory(category)}
          >
            <span>{CONTACT_CATEGORY_LABELS[category]}</span>
            <span className="portal-pill-count">
              {countsByCategory[category] ?? 0}
            </span>
          </button>
        ))}
      </div>

      {filteredContacts.length > 0 ? (
        <div className="portal-contact-grid">
          {filteredContacts.map((contact) => {
            const categoryLabel =
              CONTACT_CATEGORY_LABELS[contact.category] ?? contact.category;
            const telHref = normalizeTelHref(contact.phone);
            const waHref = normalizeWhatsAppHref(contact.whatsapp);

            return (
              <article
                key={contact.id}
                className={`portal-contact-card${
                  contact.category === "darurat" ? " is-urgent" : ""
                }`}
              >
                <div className="portal-card-meta">
                  <span
                    className={`portal-badge portal-badge--cat-${contact.category}`}
                  >
                    {categoryLabel}
                  </span>
                  <span className="portal-badge is-visibility">
                    {contact.isPublic ? (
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

                <div className="portal-contact-identity">
                  <h2 className="portal-contact-name">{contact.name}</h2>
                  <p className="portal-contact-role">{contact.roleLabel}</p>
                </div>

                <p className="portal-contact-phone">{contact.phone}</p>

                {contact.notes && (
                  <p className="portal-contact-notes">{contact.notes}</p>
                )}

                <div className="portal-contact-actions">
                  {telHref && (
                    <a
                      href={telHref}
                      className="button button--secondary portal-contact-btn"
                    >
                      <Phone size={17} aria-hidden="true" />
                      <span>Telepon</span>
                    </a>
                  )}
                  {waHref && (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="button button--primary portal-contact-btn portal-contact-btn--wa"
                    >
                      <MessageCircle size={17} aria-hidden="true" />
                      <span>WhatsApp</span>
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : contacts.length === 0 ? (
        <div className="portal-empty-state">
          <div className="portal-empty-icon" aria-hidden="true">
            <Phone size={28} />
          </div>
          <h2>Belum ada nomor yang disimpan</h2>
          <p>
            Nomor pengurus dan layanan darurat akan muncul di sini begitu Ketua
            RT menambahkannya.
          </p>
          {isChairman && (
            <Link
              href="/app/portal-admin?tab=kontak"
              className="button button--primary portal-action-btn"
            >
              <Plus size={17} aria-hidden="true" />
              <span>Tambah kontak pertama</span>
            </Link>
          )}
        </div>
      ) : (
        <div className="portal-empty-state">
          <div className="portal-empty-icon" aria-hidden="true">
            <Phone size={28} />
          </div>
          <h2>Belum ada kontak pada kategori ini</h2>
          <p>
            Pilih kategori lain atau tampilkan semua kontak penting RT.05.
          </p>
          <button
            type="button"
            className="button button--secondary portal-action-btn"
            onClick={() => setSelectedCategory("all")}
          >
            <RotateCcw size={16} aria-hidden="true" />
            <span>Tampilkan semua kontak</span>
          </button>
        </div>
      )}
    </section>
  );
}
