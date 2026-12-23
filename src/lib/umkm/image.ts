const MAX_IMAGE_DIMENSION = 640;
const MAX_DATA_URL_LENGTH = 160_000;

export function formatUmkmRupiah(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function buildUmkmOrderWhatsAppHref(input: {
  whatsapp: string;
  shopName: string;
  productName?: string;
  price?: number;
  unitLabel?: string | null;
}): string | null {
  const digits = input.whatsapp.replace(/\D/g, "");
  if (digits.length < 8) return null;
  const intl = digits.startsWith("0")
    ? `62${digits.slice(1)}`
    : digits.startsWith("62")
      ? digits
      : digits;

  const message = input.productName
    ? `Halo ${input.shopName}, saya mau pesan ${input.productName}${
        typeof input.price === "number"
          ? ` (${formatUmkmRupiah(input.price)}${input.unitLabel ? `/${input.unitLabel}` : ""})`
          : ""
      } dari Portal RT.05. Apakah masih tersedia?`
    : `Halo ${input.shopName}, saya lihat lapaknya di Portal RT.05 dan mau tanya produknya.`;

  return `https://wa.me/${intl}?text=${encodeURIComponent(message)}`;
}

export async function compressUmkmImageFile(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("File yang dipilih harus berupa foto (JPG, PNG, atau WebP).");
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error("Ukuran foto terlalu besar (maksimal 12 MB).");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("Foto tidak dapat dibaca. Coba pilih foto lain."));
      element.src = objectUrl;
    });

    const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Browser belum mendukung pemrosesan foto.");
    ctx.drawImage(img, 0, 0, width, height);

    const qualities = [0.78, 0.65, 0.52];
    for (const mime of ["image/webp", "image/jpeg"] as const) {
      for (const quality of qualities) {
        const dataUrl = canvas.toDataURL(mime, quality);
        if (
          (dataUrl.startsWith("data:image/webp;base64,") ||
            dataUrl.startsWith("data:image/jpeg;base64,")) &&
          dataUrl.length <= MAX_DATA_URL_LENGTH
        ) {
          return dataUrl;
        }
      }
    }

    throw new Error("Foto masih terlalu besar setelah dikompres. Coba pakai foto yang lebih sederhana.");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
