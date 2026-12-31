"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  EyeOff,
  Image as ImageIcon,
  LoaderCircle,
  Lock,
  Package,
  Pencil,
  Plus,
  Save,
  Store,
  Trash2,
  X,
} from "lucide-react";
import {
  compressUmkmImageFile,
  formatUmkmRupiah,
} from "@/lib/umkm/image";
import {
  UMKM_CATEGORIES,
  UMKM_CATEGORY_LABELS,
  type UmkmCategory,
  type UmkmProductDto,
  type UmkmShopDetailDto,
} from "@/lib/umkm/types";

interface ResidentUmkmManagerProps {
  initialShop: UmkmShopDetailDto | null;
  houseLabel: string;
}

interface FeedbackState {
  kind: "success" | "error";
  message: string;
}

function estimateDataUrlKb(dataUrl: string): number {
  const base64Part = dataUrl.split(",")[1] ?? "";
  return Math.max(1, Math.round((base64Part.length * 3) / 4 / 1024));
}

async function mutateUmkmJson<T>(
  url: string,
  method: "PUT" | "POST" | "PATCH" | "DELETE",
  body?: unknown,
): Promise<T & { message?: string }> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      cache: "no-store",
      credentials: "same-origin",
      headers:
        body !== undefined ? { "content-type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Koneksi terputus. Periksa jaringan lalu coba lagi.");
  }

  const payload = (await response.json().catch(() => null)) as
    | (T & { message?: unknown })
    | null;

  if (!response.ok) {
    const serverMessage =
      payload && typeof payload.message === "string" && payload.message.trim()
        ? payload.message
        : null;
    if (serverMessage) throw new Error(serverMessage);
    if (response.status === 401) {
      throw new Error("Sesi kamu sudah berakhir. Silakan masuk kembali.");
    }
    if (response.status === 403) {
      throw new Error(
        "Hanya akun warga aktif yang bisa menyimpan perubahan lapak ini.",
      );
    }
    throw new Error("Perubahan belum bisa disimpan. Silakan coba lagi.");
  }

  return (payload ?? {}) as T & { message?: string };
}

export function ResidentUmkmManager({
  initialShop,
  houseLabel,
}: ResidentUmkmManagerProps) {
  const router = useRouter();
  const productFormRef = useRef<HTMLFormElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const deleteCancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const [shop, setShop] = useState<UmkmShopDetailDto | null>(initialShop);
  const [products, setProducts] = useState<UmkmProductDto[]>(
    initialShop?.products ?? [],
  );
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Section 1: Shop profile form state
  const [shopName, setShopName] = useState(initialShop?.name ?? "");
  const [shopCategory, setShopCategory] = useState<UmkmCategory>(
    initialShop?.category ?? "makanan",
  );
  const [shopDescription, setShopDescription] = useState(
    initialShop?.description ?? "",
  );
  const [shopWhatsapp, setShopWhatsapp] = useState(initialShop?.whatsapp ?? "");
  const [shopOpenHours, setShopOpenHours] = useState(
    initialShop?.openHours ?? "",
  );
  const [shopIsOpen, setShopIsOpen] = useState(initialShop?.isOpen ?? true);
  const [savingShop, setSavingShop] = useState(false);

  // Section 2: Product form state
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productName, setProductName] = useState("");
  const [productPriceText, setProductPriceText] = useState("");
  const [productUnitLabel, setProductUnitLabel] = useState("");
  const [productDescription, setProductDescription] = useState("");
  const [productIsAvailable, setProductIsAvailable] = useState(true);
  const [productImageDataUrl, setProductImageDataUrl] = useState<string | null>(
    null,
  );
  const [photoInfoText, setPhotoInfoText] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);

  // Row quick toggle & delete confirmation state
  const [togglingProductId, setTogglingProductId] = useState<string | null>(
    null,
  );
  const [deleteTarget, setDeleteTarget] = useState<UmkmProductDto | null>(null);
  const [deletingProduct, setDeletingProduct] = useState(false);

  useEffect(() => {
    if (!deleteTarget) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const timer = window.setTimeout(() => {
      deleteCancelBtnRef.current?.focus();
    }, 20);

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !deletingProduct) {
        setDeleteTarget(null);
        previousFocusRef.current?.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [deleteTarget, deletingProduct]);

  function resetProductForm() {
    setEditingProductId(null);
    setProductName("");
    setProductPriceText("");
    setProductUnitLabel("");
    setProductDescription("");
    setProductIsAvailable(true);
    setProductImageDataUrl(null);
    setPhotoInfoText(null);
    setPhotoError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function startEditProduct(product: UmkmProductDto) {
    setEditingProductId(product.id);
    setProductName(product.name);
    setProductPriceText(String(product.price));
    setProductUnitLabel(product.unitLabel ?? "");
    setProductDescription(product.description ?? "");
    setProductIsAvailable(product.isAvailable);
    setProductImageDataUrl(product.imageDataUrl);
    setPhotoInfoText(
      product.imageDataUrl
        ? `Foto tersimpan (~${estimateDataUrlKb(product.imageDataUrl)} KB)`
        : null,
    );
    setPhotoError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    productFormRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  function openDeleteModal(product: UmkmProductDto) {
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    setDeleteTarget(product);
  }

  function closeDeleteModal() {
    if (deletingProduct) return;
    setDeleteTarget(null);
    previousFocusRef.current?.focus();
  }

  async function handleCopyShopLink() {
    if (!shop) return;
    const url = `${window.location.origin}/umkm/${shop.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2400);
    } catch {
      setFeedback({
        kind: "error",
        message: "Tautan belum bisa disalin otomatis. Buka halaman toko lalu salin dari browser.",
      });
    }
  }

  async function handleSaveShop(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);

    const cleanedName = shopName.trim();
    const cleanedDesc = shopDescription.trim();
    const cleanedWa = shopWhatsapp.trim();
    const cleanedHours = shopOpenHours.trim();

    if (cleanedName.length < 2) {
      setFeedback({
        kind: "error",
        message: "Nama lapak minimal 2 karakter.",
      });
      return;
    }
    if (cleanedDesc.length < 5) {
      setFeedback({
        kind: "error",
        message: "Deskripsi usaha minimal 5 karakter supaya tetangga paham jualanmu.",
      });
      return;
    }
    if (cleanedWa.replace(/\D/g, "").length < 8) {
      setFeedback({
        kind: "error",
        message: "Masukkan nomor WhatsApp aktif minimal 8 digit.",
      });
      return;
    }

    setSavingShop(true);
    try {
      const result = await mutateUmkmJson<{ shop?: UmkmShopDetailDto }>(
        "/api/resident/umkm/shop",
        "PUT",
        {
          name: cleanedName,
          category: shopCategory,
          description: cleanedDesc,
          whatsapp: cleanedWa,
          openHours: cleanedHours.length > 0 ? cleanedHours : null,
          isOpen: shopIsOpen,
        },
      );

      if (result.shop) {
        setShop(result.shop);
        setProducts(result.shop.products);
        setShopName(result.shop.name);
        setShopCategory(result.shop.category);
        setShopDescription(result.shop.description);
        setShopWhatsapp(result.shop.whatsapp);
        setShopOpenHours(result.shop.openHours ?? "");
        setShopIsOpen(result.shop.isOpen);
      }

      setFeedback({
        kind: "success",
        message:
          result.message ??
          (shop
            ? "Profil lapak berhasil diperbarui."
            : "Lapak berhasil dibuka. Sekarang kamu bisa menambahkan daftar produk."),
      });
      router.refresh();
    } catch (error) {
      setFeedback({
        kind: "error",
        message:
          error instanceof Error
            ? error.message
            : "Profil lapak belum bisa disimpan.",
      });
    } finally {
      setSavingShop(false);
    }
  }

  async function handleSelectPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setPhotoError(null);
    setCompressingPhoto(true);
    try {
      const compressedDataUrl = await compressUmkmImageFile(file);
      const kb = estimateDataUrlKb(compressedDataUrl);
      setProductImageDataUrl(compressedDataUrl);
      setPhotoInfoText(`Foto siap (~${kb} KB)`);
    } catch (error) {
      setPhotoError(
        error instanceof Error
          ? error.message
          : "Foto gagal diproses. Coba pilih foto lain.",
      );
    } finally {
      setCompressingPhoto(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  function handleRemovePhoto() {
    setProductImageDataUrl(null);
    setPhotoInfoText(null);
    setPhotoError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  const parsedPrice = (() => {
    const digitsOnly = productPriceText.replace(/[^\d]/g, "");
    if (!digitsOnly) return null;
    const num = Number.parseInt(digitsOnly, 10);
    return Number.isFinite(num) ? num : null;
  })();

  async function handleSaveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!shop) return;

    setFeedback(null);

    const cleanedName = productName.trim();
    const cleanedUnit = productUnitLabel.trim();
    const cleanedDesc = productDescription.trim();

    if (cleanedName.length < 2) {
      setFeedback({
        kind: "error",
        message: "Nama produk minimal 2 karakter.",
      });
      return;
    }
    if (parsedPrice === null || parsedPrice < 0) {
      setFeedback({
        kind: "error",
        message: "Isi harga produk dalam angka Rupiah yang benar.",
      });
      return;
    }

    const existingProduct = editingProductId
      ? products.find((item) => item.id === editingProductId)
      : null;

    setSavingProduct(true);
    try {
      const endpoint = editingProductId
        ? `/api/resident/umkm/products/${editingProductId}`
        : "/api/resident/umkm/products";
      const method = editingProductId ? "PATCH" : "POST";

      const result = await mutateUmkmJson<{ product?: UmkmProductDto }>(
        endpoint,
        method,
        {
          name: cleanedName,
          description: cleanedDesc.length > 0 ? cleanedDesc : null,
          price: parsedPrice,
          unitLabel: cleanedUnit.length > 0 ? cleanedUnit : null,
          imageDataUrl: productImageDataUrl,
          isAvailable: productIsAvailable,
          sortOrder: existingProduct?.sortOrder ?? 0,
        },
      );

      if (result.product) {
        const saved = result.product;
        setProducts((current) =>
          editingProductId
            ? current.map((item) => (item.id === saved.id ? saved : item))
            : [saved, ...current],
        );
      }

      setFeedback({
        kind: "success",
        message:
          result.message ??
          (editingProductId
            ? "Data produk berhasil diperbarui."
            : "Produk baru berhasil ditambahkan ke lapakmu."),
      });
      resetProductForm();
      router.refresh();
    } catch (error) {
      setFeedback({
        kind: "error",
        message:
          error instanceof Error
            ? error.message
            : "Produk belum bisa disimpan.",
      });
    } finally {
      setSavingProduct(false);
    }
  }

  async function handleQuickToggleAvailability(product: UmkmProductDto) {
    setFeedback(null);
    setTogglingProductId(product.id);
    try {
      const nextAvailable = !product.isAvailable;
      const result = await mutateUmkmJson<{ product?: UmkmProductDto }>(
        `/api/resident/umkm/products/${product.id}`,
        "PATCH",
        {
          name: product.name,
          description: product.description,
          price: product.price,
          unitLabel: product.unitLabel,
          imageDataUrl: product.imageDataUrl,
          isAvailable: nextAvailable,
          sortOrder: product.sortOrder,
        },
      );

      const updated = result.product ?? {
        ...product,
        isAvailable: nextAvailable,
      };
      setProducts((current) =>
        current.map((item) => (item.id === product.id ? updated : item)),
      );
      if (editingProductId === product.id) {
        setProductIsAvailable(updated.isAvailable);
      }
      setFeedback({
        kind: "success",
        message: updated.isAvailable
          ? `"${updated.name}" ditandai tersedia lagi.`
          : `"${updated.name}" ditandai sedang habis.`,
      });
      router.refresh();
    } catch (error) {
      setFeedback({
        kind: "error",
        message:
          error instanceof Error
            ? error.message
            : "Status stok produk belum bisa diubah.",
      });
    } finally {
      setTogglingProductId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeletingProduct(true);
    setFeedback(null);
    try {
      const targetId = deleteTarget.id;
      const targetName = deleteTarget.name;
      const result = await mutateUmkmJson<{ ok?: boolean }>(
        `/api/resident/umkm/products/${targetId}`,
        "DELETE",
      );

      setProducts((current) => current.filter((item) => item.id !== targetId));
      if (editingProductId === targetId) {
        resetProductForm();
      }
      setDeleteTarget(null);
      setFeedback({
        kind: "success",
        message: result.message ?? `"${targetName}" sudah dihapus dari lapak.`,
      });
      router.refresh();
    } catch (error) {
      setFeedback({
        kind: "error",
        message:
          error instanceof Error
            ? error.message
            : "Produk belum bisa dihapus.",
      });
    } finally {
      setDeletingProduct(false);
    }
  }

  return (
    <section
      className="umkm-manager-shell"
      aria-labelledby="umkm-manager-title"
    >
      <header className="umkm-manager-head">
        <div className="umkm-manager-head-copy">
          <p className="eyebrow umkm-eyebrow">
            <Store size={14} aria-hidden="true" />
            <span>Lapak UMKM Warga · {houseLabel}</span>
          </p>
          <h1 id="umkm-manager-title">Kelola Lapak Saya</h1>
          <p className="umkm-hero-subtitle">
            Isi profil usaha, tambahkan menu beserta fotonya, lalu bagikan
            tautan tokomu ke warga RT.05.
          </p>
        </div>
      </header>

      {shop && (
        <div className="umkm-live-banner">
          <div className="umkm-live-banner-copy">
            <div className="umkm-live-banner-badges">
              <span
                className={`portal-badge ${
                  shop.isOpen ? "umkm-status-open" : "umkm-status-closed"
                }`}
              >
                {shop.isOpen ? "Lapak Buka" : "Lapak Tutup"}
              </span>
              {shop.isHiddenByChairman && (
                <span className="portal-badge umkm-status-hidden">
                  <EyeOff size={13} aria-hidden="true" />
                  <span>Disembunyikan Ketua RT</span>
                </span>
              )}
            </div>
            <p className="umkm-live-banner-text">
              {shop.isHiddenByChairman
                ? "Lapakmu sedang disembunyikan sementara oleh Ketua RT. Kamu tetap bisa merapikan profil dan daftar produk di sini."
                : `Halaman tokomu aktif di /umkm/${shop.slug} dan bisa dibuka warga tanpa harus masuk dulu.`}
            </p>
          </div>
          <div className="umkm-live-banner-actions">
            {!shop.isHiddenByChairman && (
              <Link
                href={`/umkm/${shop.slug}`}
                className="button button--primary umkm-banner-btn"
              >
                <ExternalLink size={16} aria-hidden="true" />
                <span>Lihat halaman toko saya</span>
              </Link>
            )}
            <button
              type="button"
              className="button button--secondary umkm-banner-btn"
              onClick={handleCopyShopLink}
            >
              {copiedLink ? (
                <>
                  <Check size={16} aria-hidden="true" />
                  <span>Tautan disalin</span>
                </>
              ) : (
                <>
                  <Copy size={16} aria-hidden="true" />
                  <span>Salin tautan</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`umkm-feedback ${
            feedback.kind === "success" ? "is-success" : "is-error"
          }`}
          role={feedback.kind === "error" ? "alert" : "status"}
        >
          <div className="umkm-feedback-content">
            {feedback.kind === "success" ? (
              <CheckCircle2 size={18} aria-hidden="true" />
            ) : (
              <AlertTriangle size={18} aria-hidden="true" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            className="umkm-feedback-close"
            onClick={() => setFeedback(null)}
            aria-label="Tutup pemberitahuan"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Section 1: Shop Profile */}
      <article className="umkm-section-card" aria-labelledby="umkm-shop-sec">
        <div className="umkm-section-head">
          <div>
            <p className="umkm-step-tag">Langkah 1</p>
            <h2 id="umkm-shop-sec">Profil Lapak Saya</h2>
          </div>
          <span className="portal-badge umkm-house-badge">{houseLabel}</span>
        </div>

        <form className="umkm-form" onSubmit={handleSaveShop} noValidate>
          <div className="umkm-form-row">
            <label className="umkm-field">
              <span className="umkm-field-label">Nama lapak</span>
              <input
                type="text"
                required
                maxLength={100}
                value={shopName}
                onChange={(event) => setShopName(event.target.value)}
                placeholder="Contoh: Dapur Rumahan Bu Sari"
                className="form-input"
              />
            </label>

            <label className="umkm-field">
              <span className="umkm-field-label">Kategori usaha</span>
              <select
                value={shopCategory}
                onChange={(event) =>
                  setShopCategory(event.target.value as UmkmCategory)
                }
                className="form-input"
              >
                {UMKM_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {UMKM_CATEGORY_LABELS[category]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="umkm-field">
            <span className="umkm-field-label">Deskripsi usaha</span>
            <textarea
              required
              maxLength={500}
              rows={3}
              value={shopDescription}
              onChange={(event) => setShopDescription(event.target.value)}
              placeholder="Ceritakan singkat jualanmu, misalnya lauk matang tiap pagi, kue pesanan, atau jasa servis AC."
              className="form-input form-textarea"
            />
          </label>

          <div className="umkm-form-row">
            <label className="umkm-field">
              <span className="umkm-field-label">Nomor WhatsApp pemesanan</span>
              <input
                type="tel"
                inputMode="tel"
                required
                maxLength={40}
                value={shopWhatsapp}
                onChange={(event) => setShopWhatsapp(event.target.value)}
                placeholder="Contoh: 081234567890"
                className="form-input"
              />
              <span className="form-note">
                Tombol pesan warga akan langsung membuka chat ke nomor ini.
              </span>
            </label>

            <label className="umkm-field">
              <span className="umkm-field-label">Jam buka (opsional)</span>
              <input
                type="text"
                maxLength={120}
                value={shopOpenHours}
                onChange={(event) => setShopOpenHours(event.target.value)}
                placeholder="Contoh: Setiap hari 07.00 - 20.00"
                className="form-input"
              />
            </label>
          </div>

          <label className="umkm-checkbox-card">
            <input
              type="checkbox"
              checked={shopIsOpen}
              onChange={(event) => setShopIsOpen(event.target.checked)}
              className="umkm-checkbox-input"
            />
            <span className="umkm-checkbox-copy">
              <strong>Lapak sedang buka (terima pesanan)</strong>
              <span>
                Kalau dimatikan, tokomu tetap tampil di katalog tapi tombol
                pesan produk dinonaktifkan sementara.
              </span>
            </span>
          </label>

          <div className="umkm-form-actions">
            <button
              type="submit"
              disabled={savingShop}
              className="button button--primary"
            >
              {savingShop ? (
                <LoaderCircle
                  size={17}
                  className="spinner"
                  aria-hidden="true"
                />
              ) : (
                <Save size={17} aria-hidden="true" />
              )}
              <span>
                {savingShop
                  ? "Menyimpan..."
                  : shop
                    ? "Simpan Profil Lapak"
                    : "Buka Lapak Sekarang"}
              </span>
            </button>
          </div>
        </form>
      </article>

      {/* Section 2: Product List & Form */}
      <article className="umkm-section-card" aria-labelledby="umkm-prod-sec">
        <div className="umkm-section-head">
          <div>
            <p className="umkm-step-tag">Langkah 2</p>
            <h2 id="umkm-prod-sec">Daftar Produk / Jualan</h2>
          </div>
          {shop && (
            <span className="umkm-section-count">{products.length}/40</span>
          )}
        </div>

        {!shop ? (
          <div className="umkm-locked-section">
            <div className="umkm-locked-icon" aria-hidden="true">
              <Lock size={22} />
            </div>
            <div>
              <h3>Simpan profil lapak dulu</h3>
              <p>
                Begitu profil lapak di atas disimpan, bagian ini langsung terbuka
                untuk menambahkan produk, harga, dan fotonya dari HP kamu.
              </p>
            </div>
          </div>
        ) : (
          <>
            <form
              ref={productFormRef}
              className="umkm-form umkm-product-form"
              onSubmit={handleSaveProduct}
              noValidate
            >
              <div className="umkm-product-form-head">
                <h3>
                  {editingProductId
                    ? "Edit Produk"
                    : "Tambah Produk atau Jasa Baru"}
                </h3>
                {editingProductId && (
                  <button
                    type="button"
                    className="button button--secondary umkm-inline-btn"
                    onClick={resetProductForm}
                  >
                    <X size={15} aria-hidden="true" />
                    <span>Batal edit</span>
                  </button>
                )}
              </div>

              <label className="umkm-field">
                <span className="umkm-field-label">Nama produk atau jasa</span>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={productName}
                  onChange={(event) => setProductName(event.target.value)}
                  placeholder="Contoh: Nasi Uduk Komplit atau Cuci AC 1 PK"
                  className="form-input"
                />
              </label>

              <div className="umkm-form-row">
                <label className="umkm-field">
                  <span className="umkm-field-label">Harga (Rupiah)</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={productPriceText}
                    onChange={(event) =>
                      setProductPriceText(
                        event.target.value.replace(/[^\d]/g, ""),
                      )
                    }
                    placeholder="Contoh: 15000"
                    className="form-input"
                  />
                  <span className="form-note">
                    {parsedPrice !== null
                      ? `Tampil sebagai ${formatUmkmRupiah(parsedPrice)}`
                      : "Tulis angka saja tanpa titik, misalnya 15000."}
                  </span>
                </label>

                <label className="umkm-field">
                  <span className="umkm-field-label">Satuan (opsional)</span>
                  <input
                    type="text"
                    maxLength={40}
                    value={productUnitLabel}
                    onChange={(event) =>
                      setProductUnitLabel(event.target.value)
                    }
                    placeholder="porsi, bungkus, kg, jam"
                    className="form-input"
                  />
                </label>
              </div>

              <label className="umkm-field">
                <span className="umkm-field-label">
                  Deskripsi singkat (opsional)
                </span>
                <textarea
                  maxLength={400}
                  rows={2}
                  value={productDescription}
                  onChange={(event) =>
                    setProductDescription(event.target.value)
                  }
                  placeholder="Isi porsi, pilihan rasa, atau info pemesanan."
                  className="form-input form-textarea"
                />
              </label>

              <div className="umkm-field">
                <span className="umkm-field-label">
                  Foto produk (opsional)
                </span>
                <div className="umkm-photo-uploader">
                  <input
                    ref={fileInputRef}
                    id="umkm-product-photo-input"
                    type="file"
                    accept="image/*"
                    onChange={handleSelectPhoto}
                    className="umkm-file-input-hidden"
                  />

                  <div className="umkm-photo-controls">
                    <label
                      htmlFor="umkm-product-photo-input"
                      className={`button button--secondary umkm-photo-pick-btn${
                        compressingPhoto ? " is-busy" : ""
                      }`}
                    >
                      {compressingPhoto ? (
                        <LoaderCircle
                          size={16}
                          className="spinner"
                          aria-hidden="true"
                        />
                      ) : (
                        <Camera size={16} aria-hidden="true" />
                      )}
                      <span>
                        {compressingPhoto
                          ? "Memperkecil foto..."
                          : productImageDataUrl
                            ? "Ganti foto produk"
                            : "Pilih foto dari galeri HP"}
                      </span>
                    </label>

                    {productImageDataUrl && (
                      <button
                        type="button"
                        className="button button--danger umkm-inline-btn"
                        onClick={handleRemovePhoto}
                        disabled={compressingPhoto}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                        <span>Hapus foto</span>
                      </button>
                    )}
                  </div>

                  {photoInfoText && !photoError && (
                    <p className="umkm-photo-status" role="status">
                      <CheckCircle2 size={15} aria-hidden="true" />
                      <span>{photoInfoText}</span>
                    </p>
                  )}

                  {photoError && (
                    <p className="form-error" role="alert">
                      {photoError}
                    </p>
                  )}

                  {productImageDataUrl ? (
                    <div className="umkm-photo-preview-wrap">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={productImageDataUrl}
                        alt="Pratinjau foto produk"
                        className="umkm-photo-preview"
                      />
                    </div>
                  ) : (
                    <p className="form-note">
                      Foto otomatis diperkecil di browser supaya ringan dibuka
                      tetangga.
                    </p>
                  )}
                </div>
              </div>

              <label className="umkm-checkbox-card">
                <input
                  type="checkbox"
                  checked={productIsAvailable}
                  onChange={(event) =>
                    setProductIsAvailable(event.target.checked)
                  }
                  className="umkm-checkbox-input"
                />
                <span className="umkm-checkbox-copy">
                  <strong>Stok tersedia</strong>
                  <span>
                    Produk yang tersedia bisa langsung dipesan lewat tombol
                    WhatsApp.
                  </span>
                </span>
              </label>

              <div className="umkm-form-actions">
                <button
                  type="submit"
                  disabled={savingProduct || compressingPhoto}
                  className="button button--primary"
                >
                  {savingProduct ? (
                    <LoaderCircle
                      size={17}
                      className="spinner"
                      aria-hidden="true"
                    />
                  ) : editingProductId ? (
                    <Save size={17} aria-hidden="true" />
                  ) : (
                    <Plus size={17} aria-hidden="true" />
                  )}
                  <span>
                    {savingProduct
                      ? "Menyimpan..."
                      : editingProductId
                        ? "Simpan Perubahan Produk"
                        : "Tambah Produk"}
                  </span>
                </button>
              </div>
            </form>

            <div className="umkm-manager-list-section">
              <h3>Produk di Lapakmu ({products.length})</h3>
              {products.length === 0 ? (
                <div className="portal-empty-state umkm-empty-state">
                  <div className="portal-empty-icon" aria-hidden="true">
                    <Package size={26} />
                  </div>
                  <h4>Belum ada produk di daftar jualan</h4>
                  <p>
                    Tambahkan menu atau jasa pertamamu lewat formulir di atas
                    supaya warga bisa melihat harga dan langsung pesan.
                  </p>
                </div>
              ) : (
                <div className="umkm-manager-product-list">
                  {products.map((product) => {
                    const isToggling = togglingProductId === product.id;

                    return (
                      <article
                        key={product.id}
                        className={`umkm-manager-product-card${
                          product.isAvailable ? "" : " is-unavailable"
                        }`}
                      >
                        <div className="umkm-manager-product-main">
                          <div className="umkm-manager-product-thumb">
                            {product.imageDataUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={product.imageDataUrl}
                                alt={product.name}
                                className="umkm-manager-product-img"
                                loading="lazy"
                              />
                            ) : (
                              <span
                                className="umkm-manager-product-fallback"
                                aria-hidden="true"
                              >
                                <ImageIcon size={20} />
                              </span>
                            )}
                          </div>

                          <div className="umkm-manager-product-info">
                            <div className="umkm-manager-product-top">
                              <h4>{product.name}</h4>
                              <span
                                className={`portal-badge ${
                                  product.isAvailable
                                    ? "umkm-avail-yes"
                                    : "umkm-avail-no"
                                }`}
                              >
                                {product.isAvailable ? "Tersedia" : "Habis"}
                              </span>
                            </div>
                            <p className="umkm-manager-product-price">
                              {formatUmkmRupiah(product.price)}
                              {product.unitLabel
                                ? ` / ${product.unitLabel}`
                                : ""}
                            </p>
                            {product.description && (
                              <p className="umkm-manager-product-desc">
                                {product.description}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="umkm-manager-product-actions">
                          <button
                            type="button"
                            className="button button--secondary umkm-inline-btn"
                            disabled={isToggling}
                            onClick={() =>
                              handleQuickToggleAvailability(product)
                            }
                          >
                            {isToggling ? (
                              <LoaderCircle
                                size={15}
                                className="spinner"
                                aria-hidden="true"
                              />
                            ) : null}
                            <span>
                              {product.isAvailable
                                ? "Tandai Habis"
                                : "Tandai Tersedia"}
                            </span>
                          </button>

                          <button
                            type="button"
                            className="button button--secondary umkm-inline-btn"
                            onClick={() => startEditProduct(product)}
                          >
                            <Pencil size={15} aria-hidden="true" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            className="button button--danger umkm-inline-btn"
                            onClick={() => openDeleteModal(product)}
                          >
                            <Trash2 size={15} aria-hidden="true" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </article>

      {/* Accessible Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="umkm-modal-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeDeleteModal();
            }
          }}
        >
          <div
            className="umkm-modal-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="umkm-delete-modal-title"
          >
            <div className="umkm-modal-head">
              <div className="umkm-modal-icon" aria-hidden="true">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h2 id="umkm-delete-modal-title">Hapus produk ini?</h2>
                <p>
                  Produk <strong>{deleteTarget.name}</strong> akan dihapus dari
                  lapakmu dan tidak bisa dikembalikan.
                </p>
              </div>
            </div>
            <div className="umkm-modal-actions">
              <button
                ref={deleteCancelBtnRef}
                type="button"
                className="button button--secondary"
                disabled={deletingProduct}
                onClick={closeDeleteModal}
              >
                Batal
              </button>
              <button
                type="button"
                className="button button--danger"
                disabled={deletingProduct}
                onClick={handleConfirmDelete}
              >
                {deletingProduct ? (
                  <LoaderCircle
                    size={16}
                    className="spinner"
                    aria-hidden="true"
                  />
                ) : (
                  <Trash2 size={16} aria-hidden="true" />
                )}
                <span>{deletingProduct ? "Menghapus..." : "Ya, hapus"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
