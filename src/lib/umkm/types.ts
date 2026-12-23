export type UmkmCategory = "makanan" | "sembako" | "jasa" | "kerajinan" | "lainnya";

export interface UmkmProductDto {
  id: string;
  shopId: string;
  name: string;
  description: string | null;
  price: number;
  unitLabel: string | null;
  imageDataUrl: string | null;
  isAvailable: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface UmkmShopDto {
  id: string;
  slug: string;
  name: string;
  category: UmkmCategory;
  description: string;
  whatsapp: string;
  openHours: string | null;
  houseLabel: string;
  isOpen: boolean;
  isHiddenByChairman: boolean;
  productCount: number;
  previewProducts: UmkmProductDto[];
  createdAt: string;
  updatedAt: string;
}

export interface UmkmShopDetailDto extends Omit<UmkmShopDto, "previewProducts"> {
  products: UmkmProductDto[];
}

export const UMKM_CATEGORY_LABELS: Record<UmkmCategory, string> = {
  makanan: "Makanan & Minuman",
  sembako: "Sembako & Harian",
  jasa: "Jasa & Servis",
  kerajinan: "Kerajinan & Produk",
  lainnya: "Lainnya",
};

export const UMKM_CATEGORIES: readonly UmkmCategory[] = [
  "makanan",
  "sembako",
  "jasa",
  "kerajinan",
  "lainnya",
] as const;
