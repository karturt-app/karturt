import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  CalendarDays,
  Cctv,
  Megaphone,
  MessageCircle,
  Phone,
  PhoneCall,
  Pin,
  Store,
  WalletCards,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { PortalLinkFolders } from "@/components/portal-link-folders";
import { PortalLoginModalHost, PortalLoginTrigger } from "@/components/portal-login-modal";
import { PortalRetryCard } from "@/components/portal-retry";
import { PortalRunningText } from "@/components/portal-running-text";
import { SiteFooter } from "@/components/site-footer";
import { SessionCheckNotice } from "@/components/session-check-notice";
import { ThemeToggle } from "@/components/theme-toggle";
import { resolveSessionEntry } from "@/lib/auth/session-entry";
import {
  DEFAULT_PUBLIC_SETTINGS,
  loadDefaultPublicHomeData,
} from "@/lib/portal/public-load";
import { buildPortalRunningText } from "@/lib/portal/running-text";
import {
  normalizeTelHref,
  normalizeWhatsAppHref,
} from "@/lib/portal/service";
import {
  ANNOUNCEMENT_CATEGORY_LABELS,
  CONTACT_CATEGORY_LABELS,
} from "@/lib/portal/types";
import { formatUmkmRupiah } from "@/lib/umkm/image";
import { UMKM_CATEGORY_LABELS } from "@/lib/umkm/types";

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

export default async function Home() {
  const sessionEntry = await resolveSessionEntry();
  if (sessionEntry.kind === "redirect") redirect(sessionEntry.destination);

  const homeData = await loadDefaultPublicHomeData();
  const heroSettings = homeData.settings.ok ? homeData.settings.data : DEFAULT_PUBLIC_SETTINGS;
  const tickerText = buildPortalRunningText(
    heroSettings.runningText,
    homeData.announcements.ok ? homeData.announcements.data : [],
  );
  const featuredShops = homeData.umkm.ok ? homeData.umkm.data.slice(0, 3) : [];
  const showConsolidatedError = homeData.allSectionsFailed;

  return (
    <main className="page-shell home-shell">
      <header className="topbar">
        <Brand />
        <div className="topbar-actions">
          <ThemeToggle />
        </div>
      </header>

      <PortalRunningText text={tickerText} enabled={heroSettings.runningTextEnabled} />

      {sessionEntry.kind === "unavailable" && <SessionCheckNotice retryHref="/" />}

      {showConsolidatedError && sessionEntry.kind !== "unavailable" && (
        <PortalRetryCard
          title="Sebagian data portal belum bisa dimuat"
          description="Koneksi ke database sedang terganggu. Coba lagi sebentar lagi."
        />
      )}

      <section className="portal-landing-hero" aria-labelledby="home-title">
        <div className="hero-copy portal-landing-hero-copy">
          <p className="eyebrow portal-eyebrow">RT.05 RW.04 Jrebeng Wetan</p>
          <h1 id="home-title">{heroSettings.portalTitle}</h1>
          <p className="hero-description">{heroSettings.portalSubtitle}</p>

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

          <ul className="portal-landing-pillars" aria-label="Menu yang tersedia di Portal RT.05">
            <li className="portal-pillar-item">
              <WalletCards size={14} className="portal-pillar-icon" aria-hidden="true" />
              <span className="portal-pillar-short" aria-hidden="true">Iuran</span>
              <span className="portal-pillar-full">Kartu Iuran</span>
            </li>
            <li className="portal-pillar-item">
              <Cctv size={14} className="portal-pillar-icon" aria-hidden="true" />
              <span className="portal-pillar-short" aria-hidden="true">CCTV</span>
              <span className="portal-pillar-full">CCTV Lingkungan</span>
            </li>
            <li className="portal-pillar-item">
              <Store size={14} className="portal-pillar-icon" aria-hidden="true" />
              <span className="portal-pillar-short" aria-hidden="true">UMKM</span>
              <span className="portal-pillar-full">UMKM</span>
            </li>
            <li className="portal-pillar-item">
              <PhoneCall size={14} className="portal-pillar-icon" aria-hidden="true" />
              <span className="portal-pillar-short" aria-hidden="true">Darurat</span>
              <span className="portal-pillar-full">Kontak Darurat</span>
            </li>
          </ul>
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

        {!homeData.announcements.ok ? (
          <PortalRetryCard
            title="Pengumuman belum bisa dimuat"
            description="Koneksi sedang terganggu. Pengumuman terbaru akan tampil lagi setelah pulih."
            showRetry={!showConsolidatedError}
            role={showConsolidatedError ? "status" : "alert"}
          />
        ) : homeData.announcements.data.length > 0 ? (
          <div className="portal-public-announcements">
            {homeData.announcements.data.map((item) => (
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

        {!homeData.umkm.ok ? (
          <PortalRetryCard
            title="Daftar UMKM belum bisa dimuat"
            description="Koneksi ke data lapak warga sedang terganggu."
            showRetry={!showConsolidatedError}
            role={showConsolidatedError ? "status" : "alert"}
          />
        ) : featuredShops.length > 0 ? (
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

        {!homeData.contacts.ok ? (
          <PortalRetryCard
            title="Nomor darurat belum bisa dimuat"
            description="Koneksi ke daftar kontak sedang terganggu. Untuk darurat, hubungi 112."
            showRetry={!showConsolidatedError}
            role={showConsolidatedError ? "status" : "alert"}
          />
        ) : homeData.contacts.data.length > 0 ? (
          <div className="portal-contacts-grid">
            {homeData.contacts.data.map((contact) => {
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
                Ketua RT bisa menambah kontak pengurus atau nomor darurat dari menu Kelola Portal.
              </p>
            </div>
          </div>
        )}
      </section>

      <section className="portal-public-band" aria-labelledby="public-links-title">
        <div className="portal-section-head">
          <div>
            <p className="eyebrow portal-eyebrow">Arsip &amp; dokumen warga</p>
            <h2 id="public-links-title">Folder Laporan &amp; Kegiatan RT</h2>
          </div>
        </div>
        {!homeData.links.ok ? (
          <PortalRetryCard
            title="Folder laporan belum bisa dimuat"
            description="Arsip dokumen belum dapat diambil karena koneksi terganggu."
            showRetry={!showConsolidatedError}
            role={showConsolidatedError ? "status" : "alert"}
          />
        ) : (
          <PortalLinkFolders links={homeData.links.data} />
        )}
      </section>

      <SiteFooter />
    </main>
  );
}
