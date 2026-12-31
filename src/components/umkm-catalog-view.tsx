"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  MapPin,
  MessageCircle,
  Package,
  Palette,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Store,
  Utensils,
  Wrench,
  X,
} from "lucide-react";
import type { AppRole } from "@/lib/auth/permissions";
import {
  buildUmkmOrderWhatsAppHref,
  formatUmkmRupiah,
} from "@/lib/umkm/image";
import {
  UMKM_CATEGORIES,
  UMKM_CATEGORY_LABELS,
  type UmkmCategory,
  type UmkmShopDto,
} from "@/lib/umkm/types";

interface UmkmCatalogViewProps {
  shops: UmkmShopDto[];
  viewerRole: AppRole | null;
  loadError?: boolean;
}

function renderCategoryIcon(category: UmkmCategory, size = 16) {
  switch (category) {
    case "makanan":
      return <Utensils size={size} aria-hidden="true" />;
    case "sembako":
      return <ShoppingBag size={size} aria-hidden="true" />;
    case "jasa":
      return <Wrench size={size} aria-hidden="true" />;
    case "kerajinan":
      return <Palette size={size} aria-hidden="true" />;
    default:
      return <Package size={size} aria-hidden="true" />;
  }
}

export function UmkmCatalogView({
  shops,
  viewerRole,
  loadError = false,
}: UmkmCatalogViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<
    "all" | UmkmCategory
  >("all");

  const countsByCategory = useMemo(() => {
    const counts: Record<string, number> = { all: shops.length };
    for (const category of UMKM_CATEGORIES) {
      counts[category] = 0;
    }
    for (const shop of shops) {
      counts[shop.category] = (counts[shop.category] ?? 0) + 1;
    }
    return counts;
  }, [shops]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredShops = useMemo(() => {
    return shops.filter((shop) => {
      if (selectedCategory !== "all" && shop.category !== selectedCategory) {
        return false;
      }
      if (!normalizedQuery) return true;

      const categoryLabel = UMKM_CATEGORY_LABELS[shop.category].toLowerCase();
      const haystack = [
        shop.name,
        shop.description,
        shop.houseLabel,
        categoryLabel,
        shop.openHours ?? "",
        ...shop.previewProducts.flatMap((product) => [
          product.name,
          product.description ?? "",
        ]),
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(normalizedQuery);
    });
  }, [shops, selectedCategory, normalizedQuery]);

  const hasActiveFilter =
    selectedCategory !== "all" || normalizedQuery.length > 0;

  function resetFilters() {
    setSearchQuery("");
    setSelectedCategory("all");
  }

  return (
    <section
      className="umkm-catalog-shell"
      aria-labelledby="umkm-catalog-title"
    >
      <header className="umkm-hero">
        <div className="umkm-hero-copy">
          <p className="eyebrow umkm-eyebrow">
            <Store size={14} aria-hidden="true" />
            <span>Lapak Warga RT.05</span>
          </p>
          <h1 id="umkm-catalog-title">UMKM &amp; Usaha Tetangga</h1>
          <p className="umkm-hero-subtitle">
            Belanja masakan rumahan, kebutuhan harian, sampai jasa milik warga
            sekitar. Pilih lapak untuk melihat daftar harga lalu pesan langsung
            lewat WhatsApp.
          </p>
        </div>

        <div className="umkm-hero-actions">
          {viewerRole === "resident" ? (
            <Link
              href="/app/umkm-saya"
              className="button button--primary umkm-hero-btn"
            >
              <Store size={16} aria-hidden="true" />
              <span>Kelola Lapak Saya</span>
            </Link>
          ) : viewerRole !== null ? (
            <>
              {viewerRole === "rt_chairman" && (
                <Link
                  href="/app/portal-admin?tab=umkm"
                  className="button button--primary umkm-hero-btn"
                >
                  <ShieldCheck size={16} aria-hidden="true" />
                  <span>Moderasi Lapak</span>
                </Link>
              )}
              <Link
                href="/app"
                className="button button--secondary umkm-hero-btn"
              >
                <ArrowLeft size={16} aria-hidden="true" />
                <span>Kembali ke Portal</span>
              </Link>
            </>
          ) : (
            <Link href="/" className="button button--primary umkm-hero-btn">
              <Store size={16} aria-hidden="true" />
              <span>Punya usaha? Masuk untuk buka lapak</span>
            </Link>
          )}
        </div>
      </header>

      <div className="umkm-controls">
        <div className="umkm-search-wrap">
          <Search
            size={18}
            className="umkm-search-icon"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Cari nama lapak, makanan, atau jasa..."
            aria-label="Cari nama lapak, makanan, atau jasa"
            className="form-input umkm-search-input"
          />
          {searchQuery.length > 0 && (
            <button
              type="button"
              className="umkm-search-clear"
              onClick={() => setSearchQuery("")}
              aria-label="Hapus kata pencarian"
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>

        <div
          className="portal-filter-bar umkm-category-bar"
          role="group"
          aria-label="Filter kategori lapak UMKM"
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

          {UMKM_CATEGORIES.map((category) => (
            <button
              key={category}
              type="button"
              className={`portal-filter-pill${
                selectedCategory === category ? " is-active" : ""
              }`}
              aria-pressed={selectedCategory === category}
              onClick={() => setSelectedCategory(category)}
            >
              <span>{UMKM_CATEGORY_LABELS[category]}</span>
              <span className="portal-pill-count">
                {countsByCategory[category] ?? 0}
              </span>
            </button>
          ))}
        </div>
      </div>

      {!loadError && shops.length > 0 && (
        <div className="umkm-results-meta">
          <p className="umkm-results-count">
            Menampilkan <strong>{filteredShops.length}</strong> dari{" "}
            {shops.length} lapak warga
          </p>
          {hasActiveFilter && (
            <button
              type="button"
              className="umkm-reset-link"
              onClick={resetFilters}
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span>Atur ulang filter</span>
            </button>
          )}
        </div>
      )}

      {loadError ? (
        <div className="portal-empty-state umkm-empty-state" role="alert">
          <div className="portal-empty-icon" aria-hidden="true">
            <Store size={28} />
          </div>
          <h2>Daftar lapak belum bisa dimuat</h2>
          <p>
            Koneksi ke data lapak warga sedang terganggu. Coba muat ulang
            halaman ini sebentar lagi.
          </p>
          <button
            type="button"
            className="button button--primary umkm-hero-btn"
            onClick={() => window.location.reload()}
          >
            <RefreshCw size={16} aria-hidden="true" />
            <span>Muat ulang halaman</span>
          </button>
        </div>
      ) : shops.length === 0 ? (
        <div className="portal-empty-state umkm-empty-state">
          <div className="portal-empty-icon" aria-hidden="true">
            <Store size={28} />
          </div>
          <h2>Belum ada lapak warga yang dibuka</h2>
          <p>
            Kalau kamu jualan makanan, sembako, kerajinan, atau menawarkan jasa
            di sekitar RT.05, lapakmu bisa langsung tampil gratis di sini.
          </p>
          {viewerRole === "resident" ? (
            <Link
              href="/app/umkm-saya"
              className="button button--primary umkm-hero-btn"
            >
              <Store size={16} aria-hidden="true" />
              <span>Buka Lapak Pertama</span>
            </Link>
          ) : viewerRole === null ? (
            <Link href="/" className="button button--primary umkm-hero-btn">
              <Store size={16} aria-hidden="true" />
              <span>Punya usaha? Masuk untuk buka lapak</span>
            </Link>
          ) : null}
        </div>
      ) : filteredShops.length === 0 ? (
        <div className="portal-empty-state umkm-empty-state">
          <div className="portal-empty-icon" aria-hidden="true">
            <Search size={28} />
          </div>
          <h2>Belum ketemu lapak yang cocok</h2>
          <p>
            Coba pakai kata kunci yang lebih singkat atau lihat semua kategori
            usaha warga yang sedang aktif.
          </p>
          <button
            type="button"
            className="button button--secondary umkm-hero-btn"
            onClick={resetFilters}
          >
            <RotateCcw size={16} aria-hidden="true" />
            <span>Tampilkan semua lapak</span>
          </button>
        </div>
      ) : (
        <div className="umkm-shop-grid">
          {filteredShops.map((shop) => {
            const waHref = buildUmkmOrderWhatsAppHref({
              whatsapp: shop.whatsapp,
              shopName: shop.name,
            });
            const previewItems = shop.previewProducts.slice(0, 3);
            const remainingCount = Math.max(
              0,
              shop.productCount - previewItems.length,
            );

            return (
              <article
                key={shop.id}
                className={`umkm-shop-card${shop.isOpen ? "" : " is-closed"}`}
              >
                <div className="umkm-shop-card-top">
                  <div className="umkm-shop-card-meta">
                    <span
                      className={`portal-badge umkm-badge-category umkm-badge-category--${shop.category}`}
                    >
                      {renderCategoryIcon(shop.category, 13)}
                      <span>{UMKM_CATEGORY_LABELS[shop.category]}</span>
                    </span>
                    <span
                      className={`portal-badge ${
                        shop.isOpen
                          ? "umkm-status-open"
                          : "umkm-status-closed"
                      }`}
                    >
                      {shop.isOpen ? "Buka" : "Tutup"}
                    </span>
                  </div>

                  <h2 className="umkm-shop-title">
                    <Link
                      href={`/umkm/${shop.slug}`}
                      className="umkm-shop-title-link"
                    >
                      {shop.name}
                    </Link>
                  </h2>

                  <div className="umkm-shop-details">
                    <span className="umkm-shop-detail-item">
                      <MapPin size={14} aria-hidden="true" />
                      <span>{shop.houseLabel}</span>
                    </span>
                    {shop.openHours && (
                      <span className="umkm-shop-detail-item">
                        <Clock size={14} aria-hidden="true" />
                        <span>{shop.openHours}</span>
                      </span>
                    )}
                  </div>

                  <p className="umkm-shop-desc">{shop.description}</p>
                </div>

                {previewItems.length > 0 ? (
                  <div
                    className="umkm-preview-strip"
                    aria-label={`Contoh produk ${shop.name}`}
                  >
                    {previewItems.map((product) => (
                      <div key={product.id} className="umkm-preview-item">
                        <div className="umkm-preview-thumb">
                          {product.imageDataUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={product.imageDataUrl}
                              alt={product.name}
                              className="umkm-preview-img"
                              loading="lazy"
                            />
                          ) : (
                            <span
                              className="umkm-preview-fallback"
                              aria-hidden="true"
                            >
                              {renderCategoryIcon(shop.category, 16)}
                            </span>
                          )}
                        </div>
                        <div className="umkm-preview-copy">
                          <span className="umkm-preview-name">
                            {product.name}
                          </span>
                          <span className="umkm-preview-price">
                            {formatUmkmRupiah(product.price)}
                            {product.unitLabel ? `/${product.unitLabel}` : ""}
                          </span>
                        </div>
                        {!product.isAvailable && (
                          <span className="umkm-preview-soldout">Habis</span>
                        )}
                      </div>
                    ))}
                    {remainingCount > 0 && (
                      <p className="umkm-preview-more">
                        +{remainingCount} produk lainnya di halaman lapak
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="umkm-preview-empty">
                    Daftar produk belum diisi. Kamu bisa tanya langsung lewat
                    WhatsApp.
                  </p>
                )}

                <div className="umkm-shop-actions">
                  <Link
                    href={`/umkm/${shop.slug}`}
                    className="button button--primary umkm-card-cta"
                  >
                    <span>Lihat lapak &amp; harga</span>
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                  {waHref && (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="button button--secondary umkm-wa-quick-btn"
                      aria-label={`Chat WhatsApp ${shop.name}`}
                    >
                      <MessageCircle size={16} aria-hidden="true" />
                      <span>WhatsApp</span>
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
