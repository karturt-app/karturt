import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  CalendarDays,
  Cctv,
  ExternalLink,
  Megaphone,
  MessageCircle,
  Phone,
  Pin,
  Store,
  WalletCards,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { PortalLoginModalHost, PortalLoginTrigger } from "@/components/portal-login-modal";
import { PortalRunningText } from "@/components/portal-running-text";
import { SiteFooter } from "@/components/site-footer";
import { SessionCheckNotice } from "@/components/session-check-notice";
import { ThemeToggle } from "@/components/theme-toggle";
import { getDb } from "@/db/client";
import { resolveSessionEntry } from "@/lib/auth/session-entry";
import {
  getPublicPortalSnapshot,
  normalizeTelHref,
  normalizeWhatsAppHref,
} from "@/lib/portal/service";
import {
  ANNOUNCEMENT_CATEGORY_LABELS,
  CONTACT_CATEGORY_LABELS,
  type PortalPublicSnapshot,
} from "@/lib/portal/types";
import { formatUmkmRupiah } from "@/lib/umkm/image";
import { listPublicUmkmShops } from "@/lib/umkm/service";
import { UMKM_CATEGORY_LABELS, type UmkmShopDto } from "@/lib/umkm/types";

export const metadata: Metadata = {
  title: "Portal RT.05 · Layanan warga dalam satu pintu",
  description:
    "Portal warga RT.05: akses kartu iuran, pantauan CCTV, papan pengumuman, kontak penting, dan layanan lingkungan.",
  alternates: { canonical: "/" },
};

export const dynamic = "force-dynamic";

function formatDateId(iso: string) {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Jakarta",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

async function safeLoadPublicPortal(): Promise<PortalPublicSnapshot> {
  try {
    return await getPublicPortalSnapshot(getDb());
  } catch {
    return {
      portalTitle: "Portal RT.05",
      portalSubtitle: "Cek iuran bulanan, pantau CCTV lingkungan, baca pengumuman, dan hubungi pengurus dari satu halaman.",
      runningText: null,
      runningTextEnabled: true,
      announcements: [],
      contacts: [],
      links: [],
    };
  }
}

async function safeLoadPublicUmkm(): Promise<UmkmShopDto[]> {
  try {
    return await listPublicUmkmShops(getDb());
  } catch {
    return [];
  }
}

export default async function Home() {
  const sessionEntry = await resolveSessionEntry();
  if (sessionEntry.kind === "redirect") redirect(sessionEntry.destination);

  const [portal, umkmShops] = await Promise.all([
    safeLoadPublicPortal(),
    safeLoadPublicUmkm(),
  ]);
  const featuredShops = umkmShops.slice(0, 3);

  return (
    <main className="page-shell home-shell">
      <header className="topbar">
        <Brand />
        <div className="topbar-actions">
          <ThemeToggle />
        </div>
      </header>

      <PortalRunningText text={portal.runningText} enabled={portal.runningTextEnabled} />

      {sessionEntry.kind === "unavailable" && <SessionCheckNotice retryHref="/" />}

      <section className="portal-landing-hero" aria-labelledby="home-title">
        <div className="hero-copy portal-landing-hero-copy">
          <p className="eyebrow portal-eyebrow">RT.05 RW.02 · Perumnas 2</p>
          <h1 id="home-title">{portal.portalTitle}</h1>
          <p className="hero-description">{portal.portalSubtitle}</p>

          <div className="portal-landing-cta-row">
            <PortalLoginTrigger />
            <Link className="button button--secondary portal-hero-umkm-btn" href="/umkm">
              <Store size={16} aria-hidden="true" />
              <span>UMKM Warga</span>
            </Link>
          </div>
          <p className="portal-landing-cta-note">
            Otomatis mengenali akun Warga, Bendahara, atau Ketua RT.
          </p>

          <div className="portal-landing-pillars" aria-label="Menu yang tersedia di Portal RT.05">
            <span className="portal-pillar-chip">
              <WalletCards size={15} aria-hidden="true" />
              Kartu Iuran
            </span>
            <span className="portal-pillar-chip">
              <Cctv size={15} aria-hidden="true" />
              CCTV Lingkungan
            </span>
            <span className="portal-pillar-chip">
              <Store size={15} aria-hidden="true" />
              Lapak UMKM
            </span>
            <span className="portal-pillar-chip">
              <Megaphone size={15} aria-hidden="true" />
              Kabar &amp; Kontak RT
            </span>
          </div>
        </div>
      </section>

      <PortalLoginModalHost />

      <section className="portal-public-band" aria-labelledby="public-info-title">
        <div className="portal-section-head">
          <div>
            <p className="eyebrow portal-eyebrow">Papan kabar</p>
            <h2 id="public-info-title">Pengumuman terbaru RT.05</h2>
          </div>
          <PortalLoginTrigger variant="inline" label="Masuk untuk lihat semua" />
        </div>

        {portal.announcements.length > 0 ? (
          <div className="portal-public-announcements">
            {portal.announcements.map((item) => (
              <article
                key={item.id}
                className={`portal-announcement-card${item.isPinned ? " is-pinned" : ""}`}
              >
                <div className="portal-card-meta">
                  <span className={`portal-cat-badge portal-cat-badge--${item.category}`}>
                    {ANNOUNCEMENT_CATEGORY_LABELS[item.category]}
                  </span>
                  {item.isPinned && (
                    <span className="portal-pin-badge">
                      <Pin size={12} aria-hidden="true" /> Penting
                    </span>
                  )}
                  <time dateTime={item.createdAt}>{formatDateId(item.createdAt)}</time>
                </div>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
                {item.eventDate && (
                  <p className="portal-event-date">
                    <CalendarDays size={14} aria-hidden="true" /> {item.eventDate}
                  </p>
                )}
              </article>
            ))}
          </div>
        ) : (
          <div className="portal-empty-card">
            <Megaphone size={22} aria-hidden="true" />
            <div>
              <strong>Belum ada pengumuman baru</strong>
              <p>
                Kalau Ketua RT membagikan jadwal kerja bakti atau info penting, langsung tampil di sini.
              </p>
            </div>
          </div>
        )}
      </section>

      <section className="portal-public-band" aria-labelledby="public-umkm-title">
        <div className="portal-section-head">
          <div>
            <p className="eyebrow portal-eyebrow">Jualan tetangga</p>
            <h2 id="public-umkm-title">UMKM &amp; Lapak Warga RT.05</h2>
          </div>
          <Link className="portal-inline-link" href="/umkm">
            Lihat semua lapak
          </Link>
        </div>

        {featuredShops.length > 0 ? (
          <div className="umkm-landing-grid">
            {featuredShops.map((shop) => (
              <Link key={shop.id} href={`/umkm/${shop.slug}`} className="umkm-landing-card">
                <div className="portal-card-meta">
                  <span className="portal-badge">{UMKM_CATEGORY_LABELS[shop.category]}</span>
                  <span className={`portal-badge ${shop.isOpen ? "is-online" : "is-maintenance"}`}>
                    {shop.isOpen ? "Buka" : "Tutup"}
                  </span>
                </div>
                <h3>{shop.name}</h3>
                <p className="umkm-landing-house">{shop.houseLabel}</p>
                <p className="umkm-landing-desc">{shop.description}</p>
                {shop.previewProducts.length > 0 && (
                  <ul className="umkm-landing-preview-list">
                    {shop.previewProducts.slice(0, 2).map((product) => (
                      <li key={product.id}>
                        <span>{product.name}</span>
                        <strong>{formatUmkmRupiah(product.price)}</strong>
                      </li>
                    ))}
                  </ul>
                )}
                <span className="portal-tile-cta">Lihat lapak &amp; harga</span>
              </Link>
            ))}
          </div>
        ) : (
          <div className="portal-empty-card">
            <Store size={22} aria-hidden="true" />
            <div>
              <strong>Belum ada lapak warga yang buka</strong>
              <p>
                Punya usaha makanan, sembako, atau jasa di RT.05? Masuk pakai akun warga lalu buka lapak gratis di menu Kelola Lapak Saya.
              </p>
            </div>
          </div>
        )}
      </section>

      <section className="portal-public-band" aria-labelledby="public-contacts-title">
        <div className="portal-section-head">
          <div>
            <p className="eyebrow portal-eyebrow">Butuh bantuan cepat?</p>
            <h2 id="public-contacts-title">Nomor penting &amp; darurat</h2>
          </div>
        </div>

        {portal.contacts.length > 0 ? (
          <div className="portal-contacts-grid">
            {portal.contacts.map((contact) => {
              const telHref = normalizeTelHref(contact.phone);
              const waHref = contact.whatsapp ? normalizeWhatsAppHref(contact.whatsapp) : null;
              return (
                <article key={contact.id} className="portal-contact-card">
                  <div className="portal-contact-head">
                    <span className={`portal-cat-badge portal-cat-badge--${contact.category}`}>
                      {CONTACT_CATEGORY_LABELS[contact.category]}
                    </span>
                    <h3>{contact.name}</h3>
                    <p className="portal-contact-role">{contact.roleLabel}</p>
                    {contact.notes && <p className="portal-contact-note">{contact.notes}</p>}
                  </div>
                  <div className="portal-contact-actions">
                    {telHref && (
                      <a className="button button--secondary portal-action-btn" href={telHref}>
                        <Phone size={15} aria-hidden="true" /> Telepon
                      </a>
                    )}
                    {waHref && (
                      <a
                        className="button button--primary portal-action-btn"
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <MessageCircle size={15} aria-hidden="true" /> WhatsApp
                      </a>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="portal-empty-card">
            <Phone size={22} aria-hidden="true" />
            <div>
              <strong>Belum ada nomor yang dipasang</strong>
              <p>
                Ketua RT bisa menambah kontak pengurus, pos kamling, atau nomor darurat dari menu Kelola Portal.
              </p>
            </div>
          </div>
        )}
      </section>

      {portal.links.length > 0 && (
        <section className="portal-public-band" aria-labelledby="public-links-title">
          <div className="portal-section-head">
            <div>
              <p className="eyebrow portal-eyebrow">Tautan warga</p>
              <h2 id="public-links-title">Laporan &amp; web RT lainnya</h2>
            </div>
          </div>
          <div className="portal-links-grid">
            {portal.links.map((item) => (
              <a
                key={item.id}
                className="portal-link-card"
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                <div className="portal-link-copy">
                  <strong>{item.title}</strong>
                  <span>{item.description}</span>
                </div>
                <ExternalLink size={17} aria-hidden="true" />
              </a>
            ))}
          </div>
        </section>
      )}

      <SiteFooter />
    </main>
  );
}
