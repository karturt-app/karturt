import { getDb } from "@/db/client";
import {
  DEFAULT_PORTAL_SUBTITLE,
  DEFAULT_PORTAL_TITLE,
  loadPublicPortalAnnouncements,
  loadPublicPortalContacts,
  loadPublicPortalLinks,
  loadPublicPortalSettings,
  resolveDefaultRtUnitId,
} from "@/lib/portal/service";
import type {
  PortalAnnouncementDto,
  PortalContactDto,
  PortalLinkDto,
} from "@/lib/portal/types";
import { listPublicUmkmShops } from "@/lib/umkm/service";
import type { UmkmShopDto } from "@/lib/umkm/types";

export type SectionLoadResult<T> = { ok: true; data: T } | { ok: false };

export interface PublicPortalSettingsSummary {
  portalTitle: string;
  portalSubtitle: string;
  runningText: string | null;
  runningTextEnabled: boolean;
}

export interface PublicHomeData {
  settings: SectionLoadResult<PublicPortalSettingsSummary>;
  announcements: SectionLoadResult<PortalAnnouncementDto[]>;
  contacts: SectionLoadResult<PortalContactDto[]>;
  links: SectionLoadResult<PortalLinkDto[]>;
  umkm: SectionLoadResult<UmkmShopDto[]>;
  allSectionsFailed: boolean;
}

export interface PublicHomeLoaders {
  resolveRtUnitId: () => Promise<string | null>;
  loadSettings: (rtUnitId: string) => Promise<PublicPortalSettingsSummary>;
  loadAnnouncements: (rtUnitId: string) => Promise<PortalAnnouncementDto[]>;
  loadContacts: (rtUnitId: string) => Promise<PortalContactDto[]>;
  loadLinks: (rtUnitId: string) => Promise<PortalLinkDto[]>;
  loadUmkm: () => Promise<UmkmShopDto[]>;
}

export const DEFAULT_PUBLIC_SETTINGS: PublicPortalSettingsSummary = {
  portalTitle: DEFAULT_PORTAL_TITLE,
  portalSubtitle: DEFAULT_PORTAL_SUBTITLE,
  runningText: null,
  runningTextEnabled: true,
};

async function readSection<T>(load: () => Promise<T>): Promise<SectionLoadResult<T>> {
  try {
    return { ok: true, data: await load() };
  } catch {
    return { ok: false };
  }
}

export async function loadPublicHomeData(loaders: PublicHomeLoaders): Promise<PublicHomeData> {
  const umkmPromise = readSection(loaders.loadUmkm);

  let rtUnitId: string | null;
  try {
    rtUnitId = await loaders.resolveRtUnitId();
  } catch {
    const umkm = await umkmPromise;
    const allSectionsFailed = !umkm.ok;
    return {
      settings: { ok: false },
      announcements: { ok: false },
      contacts: { ok: false },
      links: { ok: false },
      umkm,
      allSectionsFailed,
    };
  }

  if (!rtUnitId) {
    const umkm = await umkmPromise;
    return {
      settings: { ok: true, data: { ...DEFAULT_PUBLIC_SETTINGS } },
      announcements: { ok: true, data: [] },
      contacts: { ok: true, data: [] },
      links: { ok: true, data: [] },
      umkm,
      allSectionsFailed: false,
    };
  }

  const [settings, announcements, contacts, links, umkm] = await Promise.all([
    readSection(() => loaders.loadSettings(rtUnitId)),
    readSection(() => loaders.loadAnnouncements(rtUnitId)),
    readSection(() => loaders.loadContacts(rtUnitId)),
    readSection(() => loaders.loadLinks(rtUnitId)),
    umkmPromise,
  ]);

  const allSectionsFailed =
    !announcements.ok && !contacts.ok && !links.ok && !umkm.ok;

  return {
    settings,
    announcements,
    contacts,
    links,
    umkm,
    allSectionsFailed,
  };
}

export async function loadDefaultPublicHomeData(): Promise<PublicHomeData> {
  return loadPublicHomeData({
    resolveRtUnitId: () => resolveDefaultRtUnitId(getDb()),
    loadSettings: (rtUnitId) => loadPublicPortalSettings(getDb(), rtUnitId),
    loadAnnouncements: (rtUnitId) => loadPublicPortalAnnouncements(getDb(), rtUnitId),
    loadContacts: (rtUnitId) => loadPublicPortalContacts(getDb(), rtUnitId),
    loadLinks: (rtUnitId) => loadPublicPortalLinks(getDb(), rtUnitId),
    loadUmkm: () => listPublicUmkmShops(getDb()),
  });
}
