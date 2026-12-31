"use client";

import Link from "next/link";
import {
  Clock,
  MapPin,
  MessageCircle,
  Package,
  Palette,
  Pencil,
  ShoppingBag,
  Store,
  Utensils,
  Wrench,
} from "lucide-react";
import {
  buildUmkmOrderWhatsAppHref,
  formatUmkmRupiah,
} from "@/lib/umkm/image";
import {
  UMKM_CATEGORY_LABELS,
  type UmkmCategory,
  type UmkmShopDetailDto,
} from "@/lib/umkm/types";

interface UmkmShopDetailViewProps {
  shop: UmkmShopDetailDto;
  isOwner: boolean;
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

export function UmkmShopDetailView({
  shop,
  isOwner,
}: UmkmShopDetailViewProps) {
  const shopWaHref = buildUmkmOrderWhatsAppHref({
    whatsapp: shop.whatsapp,
    shopName: shop.name,
  });

  const availableCount = shop.products.filter(
    (product) => product.isAvailable,
  ).length;

  return (
    <section
      className="umkm-detail-shell"
      aria-labelledby="umkm-shop-detail-title"
    >
      <header className="umkm-detail-header">
        <div className="umkm-detail-meta">
          <span
            className={`portal-badge umkm-badge-category umkm-badge-category--${shop.category}`}
          >
            {renderCategoryIcon(shop.category, 13)}
            <span>{UMKM_CATEGORY_LABELS[shop.category]}</span>
          </span>
          <span
            className={`portal-badge ${
              shop.isOpen ? "umkm-status-open" : "umkm-status-closed"
            }`}
          >
            {shop.isOpen ? "Buka" : "Tutup"}
          </span>
          {isOwner && (
            <span className="portal-badge umkm-owner-badge">
              <Store size={13} aria-hidden="true" />
              <span>Lapak milik Anda</span>
            </span>
          )}
        </div>

        <h1 id="umkm-shop-detail-title" className="umkm-detail-title">
          {shop.name}
        </h1>

        <div className="umkm-detail-info-row">
          <span className="umkm-shop-detail-item">
            <MapPin size={15} aria-hidden="true" />
            <span>{shop.houseLabel}</span>
          </span>
          {shop.openHours && (
            <span className="umkm-shop-detail-item">
              <Clock size={15} aria-hidden="true" />
              <span>{shop.openHours}</span>
            </span>
          )}
          <span className="umkm-shop-detail-item">
            <Package size={15} aria-hidden="true" />
            <span>
              {shop.products.length > 0
                ? `${shop.products.length} produk (${availableCount} tersedia)`
                : "Belum ada daftar produk"}
            </span>
          </span>
        </div>

        <p className="umkm-detail-desc">{shop.description}</p>

        <div className="umkm-detail-actions">
          {shopWaHref && (
            <a
              href={shopWaHref}
              target="_blank"
              rel="noopener noreferrer"
              className="button button--primary umkm-wa-cta"
            >
              <MessageCircle size={17} aria-hidden="true" />
              <span>Chat WhatsApp Penjual</span>
            </a>
          )}
          {isOwner && (
            <Link
              href="/app/umkm-saya"
              className="button button--secondary umkm-owner-edit-btn"
            >
              <Pencil size={16} aria-hidden="true" />
              <span>Edit lapak &amp; produk</span>
            </Link>
          )}
        </div>

        {!shop.isOpen && (
          <div className="umkm-closed-notice" role="status">
            <Clock size={16} aria-hidden="true" />
            <p>
              Lapak ini sedang tutup sementara. Kamu tetap bisa melihat daftar
              menu atau mengirim pesan WhatsApp untuk menanyakan jadwal buka
              berikutnya.
            </p>
          </div>
        )}
      </header>

      <div className="umkm-products-section">
        <div className="umkm-section-head">
          <h2>Daftar Produk &amp; Harga</h2>
          {shop.products.length > 0 && (
            <span className="umkm-section-count">
              {shop.products.length} item
            </span>
          )}
        </div>

        {shop.products.length === 0 ? (
          <div className="portal-empty-state umkm-empty-state">
            <div className="portal-empty-icon" aria-hidden="true">
              {renderCategoryIcon(shop.category, 28)}
            </div>
            <h2>Daftar produk belum ditambahkan</h2>
            <p>
              Penjual belum mencantumkan menu atau harga di halaman ini. Kamu
              bisa langsung tanya ketersediaan barang lewat WhatsApp.
            </p>
            <div className="umkm-empty-actions">
              {isOwner && (
                <Link
                  href="/app/umkm-saya"
                  className="button button--primary umkm-hero-btn"
                >
                  <Pencil size={16} aria-hidden="true" />
                  <span>Tambah produk pertama</span>
                </Link>
              )}
              {shopWaHref && (
                <a
                  href={shopWaHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="button button--secondary umkm-hero-btn"
                >
                  <MessageCircle size={16} aria-hidden="true" />
                  <span>Chat WhatsApp Penjual</span>
                </a>
              )}
            </div>
          </div>
        ) : (
          <div className="umkm-product-grid">
            {shop.products.map((product) => {
              const orderHref = buildUmkmOrderWhatsAppHref({
                whatsapp: shop.whatsapp,
                shopName: shop.name,
                productName: product.name,
                price: product.price,
                unitLabel: product.unitLabel,
              });
              const canOrder = shop.isOpen && product.isAvailable && !!orderHref;

              return (
                <article
                  key={product.id}
                  className={`umkm-product-card${
                    product.isAvailable ? "" : " is-unavailable"
                  }`}
                >
                  <div className="umkm-product-media">
                    {product.imageDataUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={product.imageDataUrl}
                        alt={product.name}
                        className="umkm-product-img"
                        loading="lazy"
                      />
                    ) : (
                      <div
                        className="umkm-product-placeholder"
                        aria-hidden="true"
                      >
                        {renderCategoryIcon(shop.category, 32)}
                        <span>{UMKM_CATEGORY_LABELS[shop.category]}</span>
                      </div>
                    )}
                    <span
                      className={`portal-badge umkm-product-avail-badge ${
                        product.isAvailable
                          ? "umkm-avail-yes"
                          : "umkm-avail-no"
                      }`}
                    >
                      {product.isAvailable ? "Tersedia" : "Habis"}
                    </span>
                  </div>

                  <div className="umkm-product-body">
                    <h3 className="umkm-product-name">{product.name}</h3>
                    <p className="umkm-product-price-row">
                      <span className="umkm-product-price">
                        {formatUmkmRupiah(product.price)}
                      </span>
                      {product.unitLabel && (
                        <span className="umkm-product-unit">
                          /{product.unitLabel}
                        </span>
                      )}
                    </p>
                    {product.description && (
                      <p className="umkm-product-desc">{product.description}</p>
                    )}
                  </div>

                  <div className="umkm-product-footer">
                    {canOrder ? (
                      <a
                        href={orderHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="button button--primary umkm-order-btn"
                      >
                        <MessageCircle size={16} aria-hidden="true" />
                        <span>Pesan via WhatsApp</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="button button--secondary umkm-order-btn is-disabled"
                      >
                        <span>
                          {!shop.isOpen
                            ? "Lapak sedang tutup"
                            : !product.isAvailable
                              ? "Stok sedang habis"
                              : "WhatsApp belum tersedia"}
                        </span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
