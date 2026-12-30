export type PortalAnnouncementCategory = "umum" | "ronda" | "kerja_bakti" | "darurat" | "keuangan";
export type PortalContactCategory = "pengurus" | "keamanan" | "darurat" | "layanan";
export type PortalLinkCategory = "layanan" | "laporan" | "keamanan" | "komunitas";
export type PortalLinkIconKey = "globe" | "file-text" | "camera" | "calendar" | "shield" | "folder" | "external-link";
export type PortalLinkOpenMode = "new_tab" | "embed";

export interface PortalCctvCamera {
  id: string;
  name: string;
  location: string;
  url: string | null;
  status: "online" | "maintenance";
}

export interface PortalSettingsDto {
  rtUnitId: string;
  portalTitle: string;
  portalSubtitle: string;
  runningText: string | null;
  runningTextEnabled: boolean;
  cctvUrl: string | null;
  cctvLabel: string;
  cctvNote: string | null;
  cctvEmbedEnabled: boolean;
  cctvCameras: PortalCctvCamera[];
  updatedAt: string | null;
}

export interface PortalAnnouncementDto {
  id: string;
  title: string;
  body: string;
  category: PortalAnnouncementCategory;
  isPinned: boolean;
  isPublic: boolean;
  eventDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PortalContactDto {
  id: string;
  name: string;
  roleLabel: string;
  category: PortalContactCategory;
  phone: string;
  whatsapp: string | null;
  notes: string | null;
  isPublic: boolean;
  sortOrder: number;
  updatedAt: string;
}

export interface PortalLinkDto {
  id: string;
  title: string;
  description: string;
  url: string;
  folderName: string | null;
  category: PortalLinkCategory;
  iconKey: PortalLinkIconKey;
  openMode: PortalLinkOpenMode;
  isPublic: boolean;
  sortOrder: number;
  updatedAt: string;
}

export interface DefaultLinkFolderSpec {
  name: string;
  description: string;
}

export const DEFAULT_LINK_FOLDERS: readonly DefaultLinkFolderSpec[] = [
  {
    name: "Idul Adha",
    description: "Laporan dan dokumen kegiatan Idul Adha warga RT.05.",
  },
  {
    name: "Agustusan",
    description: "Laporan pertanggungjawaban dan arsip kegiatan peringatan HUT RI.",
  },
] as const;

export interface PortalPublicSnapshot {
  portalTitle: string;
  portalSubtitle: string;
  runningText: string | null;
  runningTextEnabled: boolean;
  announcements: PortalAnnouncementDto[];
  contacts: PortalContactDto[];
  links: PortalLinkDto[];
}

export interface PortalHubSnapshot {
  settings: PortalSettingsDto;
  announcements: PortalAnnouncementDto[];
  contacts: PortalContactDto[];
  links: PortalLinkDto[];
  counts: {
    announcements: number;
    contacts: number;
    links: number;
    cameras: number;
  };
}

export const ANNOUNCEMENT_CATEGORY_LABELS: Record<PortalAnnouncementCategory, string> = {
  umum: "Pengumuman Umum",
  ronda: "Jadwal Ronda",
  kerja_bakti: "Kerja Bakti",
  darurat: "Penting / Darurat",
  keuangan: "Info Keuangan",
};

export const CONTACT_CATEGORY_LABELS: Record<PortalContactCategory, string> = {
  pengurus: "Pengurus RT",
  keamanan: "Keamanan",
  darurat: "Layanan Darurat",
  layanan: "Layanan Lingkungan",
};

export const LINK_CATEGORY_LABELS: Record<PortalLinkCategory, string> = {
  layanan: "Layanan Warga",
  laporan: "Laporan & Transparansi",
  keamanan: "Keamanan Lingkungan",
  komunitas: "Kegiatan Warga",
};
