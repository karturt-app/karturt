"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Cctv,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  FolderOpen,
  Globe,
  LoaderCircle,
  Lock,
  Megaphone,
  Pencil,
  Phone,
  Pin,
  Plus,
  Save,
  Settings,
  Store,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { formatPortalDateTime, getHostnameLabel } from "@/lib/portal/format";
import {
  ANNOUNCEMENT_CATEGORY_LABELS,
  CONTACT_CATEGORY_LABELS,
  DEFAULT_LINK_FOLDERS,
  LINK_CATEGORY_LABELS,
  type PortalAnnouncementCategory,
  type PortalAnnouncementDto,
  type PortalCctvCamera,
  type PortalContactCategory,
  type PortalContactDto,
  type PortalHubSnapshot,
  type PortalLinkCategory,
  type PortalLinkDto,
  type PortalLinkIconKey,
  type PortalLinkOpenMode,
  type PortalSettingsDto,
} from "@/lib/portal/types";
import { UMKM_CATEGORY_LABELS, type UmkmShopDto } from "@/lib/umkm/types";

export type PortalAdminTab = "settings" | "announcements" | "contacts" | "links" | "umkm";

interface ChairmanPortalAdminProps {
  initialSnapshot: PortalHubSnapshot;
  initialUmkmShops?: UmkmShopDto[];
  initialTab?: PortalAdminTab;
}

interface FeedbackState {
  kind: "success" | "error";
  message: string;
}

interface DeleteConfirmTarget {
  type: "announcement" | "contact" | "link";
  id: string;
  label: string;
}

const DEFAULT_CCTV_PLACEHOLDER = "https://cctv-perumnas2.pages.dev";

const ANNOUNCEMENT_CATEGORIES: PortalAnnouncementCategory[] = [
  "umum",
  "ronda",
  "kerja_bakti",
  "darurat",
  "keuangan",
];

const CONTACT_CATEGORIES: PortalContactCategory[] = [
  "pengurus",
  "keamanan",
  "darurat",
  "layanan",
];

const LINK_CATEGORIES: PortalLinkCategory[] = [
  "layanan",
  "laporan",
  "keamanan",
  "komunitas",
];

const LINK_ICON_OPTIONS: Array<{ value: PortalLinkIconKey; label: string }> = [
  { value: "globe", label: "Bola Dunia (Umum)" },
  { value: "file-text", label: "Dokumen & Formulir" },
  { value: "camera", label: "Kamera / CCTV" },
  { value: "calendar", label: "Kalender & Jadwal" },
  { value: "shield", label: "Keamanan & Perlindungan" },
  { value: "folder", label: "Arsip & Berkas" },
  { value: "external-link", label: "Tautan Luar" },
];

async function mutatePortalJson<T>(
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
      headers: body !== undefined ? { "content-type": "application/json" } : undefined,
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
      throw new Error("Sesi berakhir. Silakan masuk kembali.");
    }
    if (response.status === 403) {
      throw new Error("Hanya Ketua RT aktif yang dapat menyimpan perubahan ini.");
    }
    throw new Error("Perubahan belum dapat disimpan. Silakan coba lagi.");
  }

  return (payload ?? {}) as T & { message?: string };
}

function sortAnnouncements(items: PortalAnnouncementDto[]): PortalAnnouncementDto[] {
  return [...items].sort((a, b) => {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

function sortContacts(items: PortalContactDto[]): PortalContactDto[] {
  return [...items].sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.name.localeCompare(b.name, "id-ID");
  });
}

function sortLinks(items: PortalLinkDto[]): PortalLinkDto[] {
  return [...items].sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.title.localeCompare(b.title, "id-ID");
  });
}

function createCameraDraft(index: number): PortalCctvCamera {
  return {
    id: `cam-${Date.now().toString(36)}-${index + 1}`,
    name: "",
    location: "",
    url: null,
    status: "online",
  };
}

export function ChairmanPortalAdmin({
  initialSnapshot,
  initialUmkmShops = [],
  initialTab = "settings",
}: ChairmanPortalAdminProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<PortalAdminTab>(initialTab);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [umkmShops, setUmkmShops] = useState<UmkmShopDto[]>(initialUmkmShops);
  const [moderatingShopId, setModeratingShopId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteConfirmTarget | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);

  // Tab 1: Settings & CCTV
  const [portalTitle, setPortalTitle] = useState(
    initialSnapshot.settings.portalTitle,
  );
  const [portalSubtitle, setPortalSubtitle] = useState(
    initialSnapshot.settings.portalSubtitle,
  );
  const [runningText, setRunningText] = useState(
    initialSnapshot.settings.runningText ?? "",
  );
  const [runningTextEnabled, setRunningTextEnabled] = useState(
    initialSnapshot.settings.runningTextEnabled,
  );
  const [cctvLabel, setCctvLabel] = useState(initialSnapshot.settings.cctvLabel);
  const [cctvUrl, setCctvUrl] = useState(initialSnapshot.settings.cctvUrl ?? "");
  const [cctvNote, setCctvNote] = useState(
    initialSnapshot.settings.cctvNote ?? "",
  );
  const [cctvEmbedEnabled, setCctvEmbedEnabled] = useState(
    initialSnapshot.settings.cctvEmbedEnabled,
  );
  const [cctvCameras, setCctvCameras] = useState<PortalCctvCamera[]>(
    initialSnapshot.settings.cctvCameras,
  );
  const [savingSettings, setSavingSettings] = useState(false);

  // Tab 2: Announcements
  const [announcements, setAnnouncements] = useState<PortalAnnouncementDto[]>(
    initialSnapshot.announcements,
  );
  const [editingAnnouncementId, setEditingAnnouncementId] = useState<
    string | null
  >(null);
  const [annTitle, setAnnTitle] = useState("");
  const [annCategory, setAnnCategory] =
    useState<PortalAnnouncementCategory>("umum");
  const [annEventDate, setAnnEventDate] = useState("");
  const [annBody, setAnnBody] = useState("");
  const [annIsPinned, setAnnIsPinned] = useState(false);
  const [annIsPublic, setAnnIsPublic] = useState(true);
  const [annSendPush, setAnnSendPush] = useState(true);
  const [savingAnnouncement, setSavingAnnouncement] = useState(false);

  // Tab 3: Contacts
  const [contacts, setContacts] = useState<PortalContactDto[]>(
    initialSnapshot.contacts,
  );
  const [editingContactId, setEditingContactId] = useState<string | null>(null);
  const [contactName, setContactName] = useState("");
  const [contactRoleLabel, setContactRoleLabel] = useState("");
  const [contactCategory, setContactCategory] =
    useState<PortalContactCategory>("pengurus");
  const [contactPhone, setContactPhone] = useState("");
  const [contactWhatsapp, setContactWhatsapp] = useState("");
  const [contactNotes, setContactNotes] = useState("");
  const [contactSortOrder, setContactSortOrder] = useState("0");
  const [contactIsPublic, setContactIsPublic] = useState(true);
  const [savingContact, setSavingContact] = useState(false);

  // Tab 4: External Links
  const [links, setLinks] = useState<PortalLinkDto[]>(initialSnapshot.links);
  const [editingLinkId, setEditingLinkId] = useState<string | null>(null);
  const [linkTitle, setLinkTitle] = useState("");
  const [linkDescription, setLinkDescription] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkFolderName, setLinkFolderName] = useState("Agustusan");
  const [linkCategory, setLinkCategory] =
    useState<PortalLinkCategory>("layanan");
  const [linkIconKey, setLinkIconKey] = useState<PortalLinkIconKey>("globe");
  const [linkOpenMode, setLinkOpenMode] =
    useState<PortalLinkOpenMode>("new_tab");
  const [linkSortOrder, setLinkSortOrder] = useState("0");
  const [linkIsPublic, setLinkIsPublic] = useState(false);
  const [savingLink, setSavingLink] = useState(false);

  useEffect(() => {
    if (!deleteTarget) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !deleting) {
        setDeleteTarget(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [deleteTarget, deleting]);

  function resetAnnouncementForm() {
    setEditingAnnouncementId(null);
    setAnnTitle("");
    setAnnCategory("umum");
    setAnnEventDate("");
    setAnnBody("");
    setAnnIsPinned(false);
    setAnnIsPublic(true);
    setAnnSendPush(true);
  }

  function startEditAnnouncement(item: PortalAnnouncementDto) {
    setEditingAnnouncementId(item.id);
    setAnnTitle(item.title);
    setAnnCategory(item.category);
    setAnnEventDate(item.eventDate ?? "");
    setAnnBody(item.body);
    setAnnIsPinned(item.isPinned);
    setAnnIsPublic(item.isPublic);
    setFeedback(null);
  }

  function resetContactForm() {
    setEditingContactId(null);
    setContactName("");
    setContactRoleLabel("");
    setContactCategory("pengurus");
    setContactPhone("");
    setContactWhatsapp("");
    setContactNotes("");
    setContactSortOrder("0");
    setContactIsPublic(true);
  }

  function startEditContact(item: PortalContactDto) {
    setEditingContactId(item.id);
    setContactName(item.name);
    setContactRoleLabel(item.roleLabel);
    setContactCategory(item.category);
    setContactPhone(item.phone);
    setContactWhatsapp(item.whatsapp ?? "");
    setContactNotes(item.notes ?? "");
    setContactSortOrder(String(item.sortOrder));
    setContactIsPublic(item.isPublic);
    setFeedback(null);
  }

  function resetLinkForm() {
    setEditingLinkId(null);
    setLinkTitle("");
    setLinkDescription("");
    setLinkUrl("");
    setLinkFolderName("Agustusan");
    setLinkCategory("layanan");
    setLinkIconKey("globe");
    setLinkOpenMode("new_tab");
    setLinkSortOrder("0");
    setLinkIsPublic(false);
  }

  function startEditLink(item: PortalLinkDto) {
    setEditingLinkId(item.id);
    setLinkTitle(item.title);
    setLinkDescription(item.description);
    setLinkUrl(item.url);
    setLinkFolderName(item.folderName ?? "");
    setLinkCategory(item.category);
    setLinkIconKey(item.iconKey);
    setLinkOpenMode(item.openMode);
    setLinkSortOrder(String(item.sortOrder));
    setLinkIsPublic(item.isPublic);
    setFeedback(null);
  }

  function updateCameraField(
    index: number,
    patch: Partial<PortalCctvCamera>,
  ) {
    setCctvCameras((prev) =>
      prev.map((cam, i) => (i === index ? { ...cam, ...patch } : cam)),
    );
  }

  function handleAddCamera() {
    if (cctvCameras.length >= 24) return;
    setCctvCameras((prev) => [...prev, createCameraDraft(prev.length)]);
  }

  function handleRemoveCamera(index: number) {
    setCctvCameras((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSaveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingSettings(true);
    setFeedback(null);
    try {
      const cleanedCameras = cctvCameras.map((cam, index) => ({
        id: cam.id.trim() || `cam-${index + 1}`,
        name: cam.name.trim(),
        location: cam.location.trim(),
        url: cam.url && cam.url.trim().length > 0 ? cam.url.trim() : null,
        status: cam.status,
      }));

      const result = await mutatePortalJson<{ settings: PortalSettingsDto }>(
        "/api/chairman/portal/settings",
        "PUT",
        {
          portalTitle: portalTitle.trim(),
          portalSubtitle: portalSubtitle.trim(),
          runningText: runningText.trim() ? runningText.trim() : null,
          runningTextEnabled,
          cctvLabel: cctvLabel.trim(),
          cctvUrl: cctvUrl.trim() ? cctvUrl.trim() : null,
          cctvNote: cctvNote.trim() ? cctvNote.trim() : null,
          cctvEmbedEnabled,
          cctvCameras: cleanedCameras,
        },
      );

      if (result.settings) {
        setPortalTitle(result.settings.portalTitle);
        setPortalSubtitle(result.settings.portalSubtitle);
        setRunningText(result.settings.runningText ?? "");
        setRunningTextEnabled(result.settings.runningTextEnabled);
        setCctvLabel(result.settings.cctvLabel);
        setCctvUrl(result.settings.cctvUrl ?? "");
        setCctvNote(result.settings.cctvNote ?? "");
        setCctvEmbedEnabled(result.settings.cctvEmbedEnabled);
        setCctvCameras(result.settings.cctvCameras);
      }

      setFeedback({
        kind: "success",
        message: result.message ?? "Pengaturan Portal RT berhasil disimpan.",
      });
      router.refresh();
    } catch (error) {
      setFeedback({
        kind: "error",
        message:
          error instanceof Error
            ? error.message
            : "Pengaturan Portal RT belum dapat disimpan.",
      });
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleSaveAnnouncement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingAnnouncement(true);
    setFeedback(null);
    try {
      const isEdit = Boolean(editingAnnouncementId);
      const payload = {
        title: annTitle.trim(),
        body: annBody.trim(),
        category: annCategory,
        isPinned: annIsPinned,
        isPublic: annIsPublic,
        eventDate: annEventDate.trim() ? annEventDate.trim() : null,
        ...(isEdit ? {} : { sendPush: annSendPush }),
      };

      const url = isEdit
        ? `/api/chairman/portal/announcements/${editingAnnouncementId}`
        : "/api/chairman/portal/announcements";
      const result = await mutatePortalJson<{
        announcement: PortalAnnouncementDto;
      }>(url, isEdit ? "PATCH" : "POST", payload);

      if (result.announcement) {
        setAnnouncements((prev) =>
          sortAnnouncements(
            isEdit
              ? prev.map((item) =>
                  item.id === result.announcement.id
                    ? result.announcement
                    : item,
                )
              : [result.announcement, ...prev],
          ),
        );
      }

      resetAnnouncementForm();
      setFeedback({
        kind: "success",
        message:
          result.message ??
          (isEdit
            ? "Pengumuman berhasil diperbarui."
            : "Pengumuman berhasil diterbitkan."),
      });
      router.refresh();
    } catch (error) {
      setFeedback({
        kind: "error",
        message:
          error instanceof Error
            ? error.message
            : "Pengumuman belum dapat disimpan.",
      });
    } finally {
      setSavingAnnouncement(false);
    }
  }

  async function handleSaveContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingContact(true);
    setFeedback(null);
    try {
      const parsedOrder = Number.parseInt(contactSortOrder, 10);
      const safeOrder =
        Number.isFinite(parsedOrder) && parsedOrder >= 0
          ? Math.min(parsedOrder, 999)
          : 0;

      const payload = {
        name: contactName.trim(),
        roleLabel: contactRoleLabel.trim(),
        category: contactCategory,
        phone: contactPhone.trim(),
        whatsapp: contactWhatsapp.trim() ? contactWhatsapp.trim() : null,
        notes: contactNotes.trim() ? contactNotes.trim() : null,
        isPublic: contactIsPublic,
        sortOrder: safeOrder,
      };

      const isEdit = Boolean(editingContactId);
      const url = isEdit
        ? `/api/chairman/portal/contacts/${editingContactId}`
        : "/api/chairman/portal/contacts";
      const result = await mutatePortalJson<{ contact: PortalContactDto }>(
        url,
        isEdit ? "PATCH" : "POST",
        payload,
      );

      if (result.contact) {
        setContacts((prev) =>
          sortContacts(
            isEdit
              ? prev.map((item) =>
                  item.id === result.contact.id ? result.contact : item,
                )
              : [...prev, result.contact],
          ),
        );
      }

      resetContactForm();
      setFeedback({
        kind: "success",
        message:
          result.message ??
          (isEdit
            ? "Kontak berhasil diperbarui."
            : "Kontak berhasil ditambahkan."),
      });
      router.refresh();
    } catch (error) {
      setFeedback({
        kind: "error",
        message:
          error instanceof Error
            ? error.message
            : "Kontak belum dapat disimpan.",
      });
    } finally {
      setSavingContact(false);
    }
  }

  async function handleSaveLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingLink(true);
    setFeedback(null);
    try {
      const parsedOrder = Number.parseInt(linkSortOrder, 10);
      const safeOrder =
        Number.isFinite(parsedOrder) && parsedOrder >= 0
          ? Math.min(parsedOrder, 999)
          : 0;

      const payload = {
        title: linkTitle.trim(),
        description: linkDescription.trim(),
        url: linkUrl.trim(),
        folderName: linkFolderName.trim() ? linkFolderName.trim() : null,
        category: linkCategory,
        iconKey: linkIconKey,
        openMode: linkOpenMode,
        isPublic: linkIsPublic,
        sortOrder: safeOrder,
      };

      const isEdit = Boolean(editingLinkId);
      const url = isEdit
        ? `/api/chairman/portal/links/${editingLinkId}`
        : "/api/chairman/portal/links";
      const result = await mutatePortalJson<{ link: PortalLinkDto }>(
        url,
        isEdit ? "PATCH" : "POST",
        payload,
      );

      if (result.link) {
        setLinks((prev) =>
          sortLinks(
            isEdit
              ? prev.map((item) =>
                  item.id === result.link.id ? result.link : item,
                )
              : [...prev, result.link],
          ),
        );
      }

      resetLinkForm();
      setFeedback({
        kind: "success",
        message:
          result.message ??
          (isEdit
            ? "Tautan layanan berhasil diperbarui."
            : "Tautan layanan berhasil ditambahkan."),
      });
      router.refresh();
    } catch (error) {
      setFeedback({
        kind: "error",
        message:
          error instanceof Error
            ? error.message
            : "Tautan layanan belum dapat disimpan.",
      });
    } finally {
      setSavingLink(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setFeedback(null);
    try {
      const endpointMap: Record<DeleteConfirmTarget["type"], string> = {
        announcement: `/api/chairman/portal/announcements/${deleteTarget.id}`,
        contact: `/api/chairman/portal/contacts/${deleteTarget.id}`,
        link: `/api/chairman/portal/links/${deleteTarget.id}`,
      };
      const result = await mutatePortalJson<{ ok: boolean }>(
        endpointMap[deleteTarget.type],
        "DELETE",
      );

      if (deleteTarget.type === "announcement") {
        setAnnouncements((prev) =>
          prev.filter((item) => item.id !== deleteTarget.id),
        );
        if (editingAnnouncementId === deleteTarget.id) {
          resetAnnouncementForm();
        }
      } else if (deleteTarget.type === "contact") {
        setContacts((prev) =>
          prev.filter((item) => item.id !== deleteTarget.id),
        );
        if (editingContactId === deleteTarget.id) {
          resetContactForm();
        }
      } else if (deleteTarget.type === "link") {
        setLinks((prev) => prev.filter((item) => item.id !== deleteTarget.id));
        if (editingLinkId === deleteTarget.id) {
          resetLinkForm();
        }
      }

      setDeleteTarget(null);
      setFeedback({
        kind: "success",
        message: result.message ?? "Data berhasil dihapus.",
      });
      router.refresh();
    } catch (error) {
      setDeleteTarget(null);
      setFeedback({
        kind: "error",
        message:
          error instanceof Error
            ? error.message
            : "Data belum dapat dihapus. Silakan coba lagi.",
      });
    } finally {
      setDeleting(false);
    }
  }

  async function handleToggleUmkmHidden(shop: UmkmShopDto) {
    setModeratingShopId(shop.id);
    setFeedback(null);
    try {
      const nextHidden = !shop.isHiddenByChairman;
      const result = await mutatePortalJson<{ shop: UmkmShopDto }>(
        `/api/chairman/umkm/${shop.id}`,
        "PATCH",
        { isHiddenByChairman: nextHidden },
      );
      if (result.shop) {
        setUmkmShops((prev) =>
          prev.map((item) => (item.id === shop.id ? result.shop : item)),
        );
      }
      setFeedback({
        kind: "success",
        message:
          result.message ??
          (nextHidden
            ? `Lapak "${shop.name}" disembunyikan dari katalog publik.`
            : `Lapak "${shop.name}" ditampilkan kembali di katalog publik.`),
      });
      router.refresh();
    } catch (error) {
      setFeedback({
        kind: "error",
        message:
          error instanceof Error
            ? error.message
            : "Status lapak belum dapat diperbarui.",
      });
    } finally {
      setModeratingShopId(null);
    }
  }

  const tabs: Array<{
    id: PortalAdminTab;
    label: string;
    Icon: typeof Settings;
    count?: number;
  }> = [
    { id: "settings", label: "Identitas & CCTV", Icon: Cctv },
    {
      id: "announcements",
      label: "Pengumuman",
      Icon: Megaphone,
      count: announcements.length,
    },
    {
      id: "contacts",
      label: "Kontak Penting",
      Icon: Phone,
      count: contacts.length,
    },
    {
      id: "links",
      label: "Aplikasi Lain",
      Icon: Globe,
      count: links.length,
    },
    {
      id: "umkm",
      label: "UMKM Warga",
      Icon: Store,
      count: umkmShops.length,
    },
  ];

  return (
    <section
      className="portal-module-shell portal-admin-shell"
      aria-labelledby="portal-admin-title"
    >
      <header className="portal-module-head">
        <div className="portal-module-head-copy">
          <p className="eyebrow">
            <Settings size={14} aria-hidden="true" />
            <span>Panel Ketua RT</span>
          </p>
          <h1 id="portal-admin-title">Kelola Portal RT.05</h1>
          <p className="portal-module-subtitle">
            Atur identitas portal, alamat CCTV lingkungan, pengumuman warga,
            kontak penting, dan daftar layanan luar dari satu tempat.
          </p>
        </div>
      </header>

      <div
        className="portal-admin-tabs"
        role="tablist"
        aria-label="Bagian pengelolaan Portal RT.05"
      >
        {tabs.map(({ id, label, Icon, count }) => {
          const isSelected = activeTab === id;
          return (
            <button
              key={id}
              id={`portal-tab-${id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={`portal-panel-${id}`}
              className={`portal-admin-tab${isSelected ? " is-active" : ""}`}
              onClick={() => {
                setActiveTab(id);
                setFeedback(null);
              }}
            >
              <Icon size={16} aria-hidden="true" />
              <span>{label}</span>
              {typeof count === "number" && (
                <span className="portal-pill-count">{count}</span>
              )}
            </button>
          );
        })}
      </div>

      {feedback && (
        <div
          className={`portal-admin-banner ${
            feedback.kind === "success" ? "is-success" : "is-error"
          }`}
          role={feedback.kind === "error" ? "alert" : "status"}
          aria-live="polite"
        >
          <div className="portal-admin-banner-copy">
            {feedback.kind === "success" ? (
              <CheckCircle2 size={18} aria-hidden="true" />
            ) : (
              <AlertTriangle size={18} aria-hidden="true" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            className="portal-banner-close"
            aria-label="Tutup pemberitahuan"
            onClick={() => setFeedback(null)}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* TAB 1: IDENTITAS & CCTV */}
      {activeTab === "settings" && (
        <div
          id="portal-panel-settings"
          role="tabpanel"
          aria-labelledby="portal-tab-settings"
          className="portal-admin-panel"
        >
          <form className="portal-admin-form" onSubmit={handleSaveSettings}>
            <div className="portal-admin-card">
              <h2>Identitas Portal</h2>
              <p className="portal-admin-card-desc">
                Judul dan keterangan ini ditampilkan di beranda Portal RT.05 dan
                halaman depan publik.
              </p>

              <div className="portal-form-grid">
                <div className="portal-field">
                  <label className="field-label" htmlFor="portal-title-input">
                    Judul Portal
                  </label>
                  <input
                    id="portal-title-input"
                    type="text"
                    className="form-input"
                    required
                    minLength={2}
                    maxLength={120}
                    value={portalTitle}
                    onChange={(event) => setPortalTitle(event.target.value)}
                    placeholder="Contoh: Portal RT.05"
                  />
                </div>

                <div className="portal-field">
                  <label
                    className="field-label"
                    htmlFor="portal-subtitle-input"
                  >
                    Deskripsi Singkat Portal
                  </label>
                  <textarea
                    id="portal-subtitle-input"
                    className="form-input form-textarea"
                    required
                    minLength={5}
                    maxLength={240}
                    rows={3}
                    value={portalSubtitle}
                    onChange={(event) => setPortalSubtitle(event.target.value)}
                    placeholder="Satu pintu layanan iuran, CCTV, pengumuman, dan informasi warga RT.05."
                  />
                </div>
              </div>
            </div>

            <div className="portal-admin-card">
              <h2>Teks Berjalan (Running Text)</h2>
              <p className="portal-admin-card-desc">
                Pengumuman yang kamu terbitkan di tab Pengumuman otomatis tampil
                di teks berjalan atas (hingga 3 kabar terbaru). Isi kolom ini
                hanya jika ingin menambahkan pesan tambahan di depan pengumuman.
              </p>

              <div className="portal-form-grid">
                <div className="portal-field">
                  <label
                    className="field-label"
                    htmlFor="portal-running-text-input"
                  >
                    Pesan Tambahan (Opsional)
                  </label>
                  <input
                    id="portal-running-text-input"
                    type="text"
                    className="form-input"
                    maxLength={300}
                    value={runningText}
                    onChange={(event) => setRunningText(event.target.value)}
                    placeholder="Kosongkan untuk menampilkan pengumuman terbaru saja"
                  />
                </div>

                <label className="portal-checkbox-row">
                  <input
                    type="checkbox"
                    checked={runningTextEnabled}
                    onChange={(event) =>
                      setRunningTextEnabled(event.target.checked)
                    }
                  />
                  <span>Tampilkan teks berjalan di bagian atas halaman</span>
                </label>
              </div>
            </div>

            <div className="portal-admin-card">
              <h2>Pengaturan Portal CCTV</h2>
              <p className="portal-admin-card-desc">
                Pasang alamat utama portal CCTV lingkungan. Warga yang masuk
                akan langsung membuka siaran CCTV di tab baru layar penuh.
              </p>

              <div className="portal-form-grid">
                <div className="portal-field">
                  <label className="field-label" htmlFor="cctv-label-input">
                    Nama Layanan CCTV
                  </label>
                  <input
                    id="cctv-label-input"
                    type="text"
                    className="form-input"
                    required
                    minLength={2}
                    maxLength={120}
                    value={cctvLabel}
                    onChange={(event) => setCctvLabel(event.target.value)}
                    placeholder="Portal CCTV RT.05"
                  />
                </div>

                <div className="portal-field">
                  <label className="field-label" htmlFor="cctv-url-input">
                    Alamat Utama Portal CCTV
                  </label>
                  <input
                    id="cctv-url-input"
                    type="url"
                    className="form-input"
                    maxLength={500}
                    value={cctvUrl}
                    onChange={(event) => setCctvUrl(event.target.value)}
                    placeholder={DEFAULT_CCTV_PLACEHOLDER}
                  />
                  <p className="form-note">
                    Contoh bawaan: {DEFAULT_CCTV_PLACEHOLDER}. Harus diawali
                    https:// atau http://.
                  </p>
                </div>

                <div className="portal-field">
                  <label className="field-label" htmlFor="cctv-note-input">
                    Catatan untuk Warga (opsional)
                  </label>
                  <textarea
                    id="cctv-note-input"
                    className="form-input form-textarea"
                    maxLength={500}
                    rows={3}
                    value={cctvNote}
                    onChange={(event) => setCctvNote(event.target.value)}
                    placeholder="Contoh: Kamera gerbang utama dan pos ronda aktif 24 jam."
                  />
                </div>
              </div>
            </div>

            <div className="portal-admin-card">
              <div className="portal-section-head">
                <div>
                  <h2>Daftar Titik Kamera ({cctvCameras.length}/24)</h2>
                  <p className="portal-admin-card-desc">
                    Tambahkan titik kamera agar warga tahu area pantauan dan
                    status masing-masing kamera.
                  </p>
                </div>
                <button
                  type="button"
                  className="button button--secondary portal-inline-btn"
                  onClick={handleAddCamera}
                  disabled={cctvCameras.length >= 24}
                >
                  <Plus size={16} aria-hidden="true" />
                  <span>Tambah kamera</span>
                </button>
              </div>

              {cctvCameras.length === 0 ? (
                <p className="portal-muted-note">
                  Belum ada titik kamera terdaftar. Klik tombol Tambah kamera
                  jika ingin menampilkan daftar titik kamera di halaman CCTV.
                </p>
              ) : (
                <div className="portal-camera-editor-list">
                  {cctvCameras.map((camera, index) => (
                    <div key={camera.id} className="portal-camera-editor-item">
                      <div className="portal-camera-editor-head">
                        <strong>Kamera #{index + 1}</strong>
                        <button
                          type="button"
                          className="button button--danger portal-inline-btn"
                          onClick={() => handleRemoveCamera(index)}
                        >
                          <Trash2 size={15} aria-hidden="true" />
                          <span>Hapus</span>
                        </button>
                      </div>

                      <div className="portal-form-grid portal-form-grid--two">
                        <div className="portal-field">
                          <label
                            className="field-label"
                            htmlFor={`cam-name-${index}`}
                          >
                            Nama Kamera
                          </label>
                          <input
                            id={`cam-name-${index}`}
                            type="text"
                            className="form-input"
                            required
                            minLength={2}
                            maxLength={80}
                            value={camera.name}
                            onChange={(event) =>
                              updateCameraField(index, {
                                name: event.target.value,
                              })
                            }
                            placeholder="Contoh: Gerbang Utama"
                          />
                        </div>

                        <div className="portal-field">
                          <label
                            className="field-label"
                            htmlFor={`cam-location-${index}`}
                          >
                            Lokasi Kamera
                          </label>
                          <input
                            id={`cam-location-${index}`}
                            type="text"
                            className="form-input"
                            required
                            minLength={2}
                            maxLength={120}
                            value={camera.location}
                            onChange={(event) =>
                              updateCameraField(index, {
                                location: event.target.value,
                              })
                            }
                            placeholder="Contoh: Pos Satpam Blok A"
                          />
                        </div>

                        <div className="portal-field">
                          <label
                            className="field-label"
                            htmlFor={`cam-url-${index}`}
                          >
                            Tautan Khusus Kamera (opsional)
                          </label>
                          <input
                            id={`cam-url-${index}`}
                            type="url"
                            className="form-input"
                            maxLength={500}
                            value={camera.url ?? ""}
                            onChange={(event) =>
                              updateCameraField(index, {
                                url: event.target.value,
                              })
                            }
                            placeholder={DEFAULT_CCTV_PLACEHOLDER}
                          />
                        </div>

                        <div className="portal-field">
                          <label
                            className="field-label"
                            htmlFor={`cam-status-${index}`}
                          >
                            Status Kamera
                          </label>
                          <select
                            id={`cam-status-${index}`}
                            className="form-input"
                            value={camera.status}
                            onChange={(event) =>
                              updateCameraField(index, {
                                status:
                                  event.target.value === "maintenance"
                                    ? "maintenance"
                                    : "online",
                              })
                            }
                          >
                            <option value="online">Online</option>
                            <option value="maintenance">Pemeliharaan</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="portal-form-actions">
              <button
                type="submit"
                className="button button--primary"
                disabled={savingSettings}
              >
                {savingSettings ? (
                  <LoaderCircle
                    size={17}
                    className="spinner"
                    aria-hidden="true"
                  />
                ) : (
                  <Save size={17} aria-hidden="true" />
                )}
                <span>
                  {savingSettings
                    ? "Menyimpan pengaturan..."
                    : "Simpan pengaturan portal"}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 2: PENGUMUMAN */}
      {activeTab === "announcements" && (
        <div
          id="portal-panel-announcements"
          role="tabpanel"
          aria-labelledby="portal-tab-announcements"
          className="portal-admin-panel"
        >
          <form
            className="portal-admin-card portal-admin-form"
            onSubmit={handleSaveAnnouncement}
          >
            <div className="portal-section-head">
              <h2>
                {editingAnnouncementId
                  ? "Ubah Pengumuman"
                  : "Terbitkan Pengumuman Baru"}
              </h2>
              {editingAnnouncementId && (
                <button
                  type="button"
                  className="button button--secondary portal-inline-btn"
                  onClick={resetAnnouncementForm}
                >
                  <X size={15} aria-hidden="true" />
                  <span>Batal edit</span>
                </button>
              )}
            </div>

            <div className="portal-form-grid">
              <div className="portal-field">
                <label className="field-label" htmlFor="ann-title-input">
                  Judul Pengumuman
                </label>
                <input
                  id="ann-title-input"
                  type="text"
                  className="form-input"
                  required
                  minLength={3}
                  maxLength={160}
                  value={annTitle}
                  onChange={(event) => setAnnTitle(event.target.value)}
                  placeholder="Contoh: Kerja Bakti Minggu Pagi"
                />
              </div>

              <div className="portal-form-grid portal-form-grid--two">
                <div className="portal-field">
                  <label className="field-label" htmlFor="ann-category-input">
                    Kategori
                  </label>
                  <select
                    id="ann-category-input"
                    className="form-input"
                    value={annCategory}
                    onChange={(event) =>
                      setAnnCategory(
                        event.target.value as PortalAnnouncementCategory,
                      )
                    }
                  >
                    {ANNOUNCEMENT_CATEGORIES.map((category) => (
                      <option key={category} value={category}>
                        {ANNOUNCEMENT_CATEGORY_LABELS[category]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="portal-field">
                  <label className="field-label" htmlFor="ann-date-input">
                    Jadwal Kegiatan (opsional)
                  </label>
                  <input
                    id="ann-date-input"
                    type="text"
                    className="form-input"
                    maxLength={40}
                    value={annEventDate}
                    onChange={(event) => setAnnEventDate(event.target.value)}
                    placeholder="Contoh: Minggu, 18 Jan · 07.00 WIB"
                  />
                </div>
              </div>

              <div className="portal-field">
                <label className="field-label" htmlFor="ann-body-input">
                  Isi Pengumuman
                </label>
                <textarea
                  id="ann-body-input"
                  className="form-input form-textarea"
                  required
                  minLength={5}
                  maxLength={4000}
                  rows={4}
                  value={annBody}
                  onChange={(event) => setAnnBody(event.target.value)}
                  placeholder="Tulis informasi lengkap untuk warga RT.05..."
                />
              </div>

              <div className="portal-checkbox-group">
                <label className="portal-checkbox-row">
                  <input
                    type="checkbox"
                    checked={annIsPinned}
                    onChange={(event) => setAnnIsPinned(event.target.checked)}
                  />
                  <span>Sematkan di posisi paling atas</span>
                </label>
                <label className="portal-checkbox-row">
                  <input
                    type="checkbox"
                    checked={annIsPublic}
                    onChange={(event) => setAnnIsPublic(event.target.checked)}
                  />
                  <span>Tampilkan juga di halaman depan publik</span>
                </label>
                {!editingAnnouncementId && (
                  <label className="portal-checkbox-row">
                    <input
                      type="checkbox"
                      checked={annSendPush}
                      onChange={(event) => setAnnSendPush(event.target.checked)}
                    />
                    <span>Kirim notifikasi push ke layar HP warga</span>
                  </label>
                )}
              </div>
            </div>

            <div className="portal-form-actions">
              <button
                type="submit"
                className="button button--primary"
                disabled={savingAnnouncement}
              >
                {savingAnnouncement ? (
                  <LoaderCircle
                    size={17}
                    className="spinner"
                    aria-hidden="true"
                  />
                ) : editingAnnouncementId ? (
                  <Save size={17} aria-hidden="true" />
                ) : (
                  <Plus size={17} aria-hidden="true" />
                )}
                <span>
                  {savingAnnouncement
                    ? "Menyimpan..."
                    : editingAnnouncementId
                      ? "Simpan perubahan"
                      : "Terbitkan pengumuman"}
                </span>
              </button>
            </div>
          </form>

          <div className="portal-admin-list-section">
            <h2>Daftar Pengumuman ({announcements.length})</h2>
            {announcements.length === 0 ? (
              <p className="portal-muted-note">
                Belum ada pengumuman yang diterbitkan.
              </p>
            ) : (
              <div className="portal-admin-list">
                {announcements.map((item) => (
                  <article key={item.id} className="portal-admin-item">
                    <div className="portal-admin-item-body">
                      <div className="portal-card-meta">
                        <span
                          className={`portal-badge portal-badge--cat-${item.category}`}
                        >
                          {ANNOUNCEMENT_CATEGORY_LABELS[item.category]}
                        </span>
                        {item.isPinned && (
                          <span className="portal-badge is-pinned">
                            <Pin size={12} aria-hidden="true" />
                            <span>Disematkan</span>
                          </span>
                        )}
                        <span className="portal-badge is-visibility">
                          {item.isPublic ? (
                            <>
                              <Eye size={12} aria-hidden="true" />
                              <span>Publik</span>
                            </>
                          ) : (
                            <>
                              <Lock size={12} aria-hidden="true" />
                              <span>Khusus warga</span>
                            </>
                          )}
                        </span>
                      </div>
                      <h3>{item.title}</h3>
                      {item.eventDate && (
                        <p className="portal-muted-caption">
                          Jadwal: {item.eventDate}
                        </p>
                      )}
                      <p className="portal-admin-item-excerpt">{item.body}</p>
                      <p className="portal-muted-caption">
                        Diperbarui {formatPortalDateTime(item.updatedAt)}
                      </p>
                    </div>
                    <div className="portal-admin-item-actions">
                      <button
                        type="button"
                        className="button button--secondary portal-inline-btn"
                        onClick={() => startEditAnnouncement(item)}
                      >
                        <Pencil size={15} aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        className="button button--danger portal-inline-btn"
                        onClick={() =>
                          setDeleteTarget({
                            type: "announcement",
                            id: item.id,
                            label: item.title,
                          })
                        }
                      >
                        <Trash2 size={15} aria-hidden="true" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: KONTAK PENTING */}
      {activeTab === "contacts" && (
        <div
          id="portal-panel-contacts"
          role="tabpanel"
          aria-labelledby="portal-tab-contacts"
          className="portal-admin-panel"
        >
          <form
            className="portal-admin-card portal-admin-form"
            onSubmit={handleSaveContact}
          >
            <div className="portal-section-head">
              <h2>
                {editingContactId ? "Ubah Kontak" : "Tambah Kontak Penting"}
              </h2>
              {editingContactId && (
                <button
                  type="button"
                  className="button button--secondary portal-inline-btn"
                  onClick={resetContactForm}
                >
                  <X size={15} aria-hidden="true" />
                  <span>Batal edit</span>
                </button>
              )}
            </div>

            <div className="portal-form-grid">
              <div className="portal-form-grid portal-form-grid--two">
                <div className="portal-field">
                  <label className="field-label" htmlFor="contact-name-input">
                    Nama Kontak
                  </label>
                  <input
                    id="contact-name-input"
                    type="text"
                    className="form-input"
                    required
                    minLength={2}
                    maxLength={120}
                    value={contactName}
                    onChange={(event) => setContactName(event.target.value)}
                    placeholder="Contoh: Bapak Hendra"
                  />
                </div>

                <div className="portal-field">
                  <label className="field-label" htmlFor="contact-role-input">
                    Jabatan atau Peran
                  </label>
                  <input
                    id="contact-role-input"
                    type="text"
                    className="form-input"
                    required
                    minLength={2}
                    maxLength={120}
                    value={contactRoleLabel}
                    onChange={(event) =>
                      setContactRoleLabel(event.target.value)
                    }
                    placeholder="Contoh: Ketua RT.05 / Pos Keamanan"
                  />
                </div>
              </div>

              <div className="portal-form-grid portal-form-grid--two">
                <div className="portal-field">
                  <label
                    className="field-label"
                    htmlFor="contact-category-input"
                  >
                    Kategori
                  </label>
                  <select
                    id="contact-category-input"
                    className="form-input"
                    value={contactCategory}
                    onChange={(event) =>
                      setContactCategory(
                        event.target.value as PortalContactCategory,
                      )
                    }
                  >
                    {CONTACT_CATEGORIES.map((category) => (
                      <option key={category} value={category}>
                        {CONTACT_CATEGORY_LABELS[category]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="portal-field">
                  <label className="field-label" htmlFor="contact-order-input">
                    Urutan Tampil (0 paling atas)
                  </label>
                  <input
                    id="contact-order-input"
                    type="number"
                    className="form-input"
                    min={0}
                    max={999}
                    value={contactSortOrder}
                    onChange={(event) =>
                      setContactSortOrder(event.target.value)
                    }
                  />
                </div>
              </div>

              <div className="portal-form-grid portal-form-grid--two">
                <div className="portal-field">
                  <label className="field-label" htmlFor="contact-phone-input">
                    Nomor Telepon
                  </label>
                  <input
                    id="contact-phone-input"
                    type="tel"
                    className="form-input"
                    required
                    minLength={3}
                    maxLength={40}
                    value={contactPhone}
                    onChange={(event) => setContactPhone(event.target.value)}
                    placeholder="Contoh: 0812-3456-7890 atau 112"
                  />
                </div>

                <div className="portal-field">
                  <label className="field-label" htmlFor="contact-wa-input">
                    Nomor WhatsApp (opsional)
                  </label>
                  <input
                    id="contact-wa-input"
                    type="tel"
                    className="form-input"
                    maxLength={40}
                    value={contactWhatsapp}
                    onChange={(event) => setContactWhatsapp(event.target.value)}
                    placeholder="Kosongkan jika tidak ada WhatsApp"
                  />
                </div>
              </div>

              <div className="portal-field">
                <label className="field-label" htmlFor="contact-notes-input">
                  Catatan Tambahan (opsional)
                </label>
                <input
                  id="contact-notes-input"
                  type="text"
                  className="form-input"
                  maxLength={240}
                  value={contactNotes}
                  onChange={(event) => setContactNotes(event.target.value)}
                  placeholder="Contoh: Siaga 24 jam atau jam layanan 08.00 sampai 20.00 WIB"
                />
              </div>

              <label className="portal-checkbox-row">
                <input
                  type="checkbox"
                  checked={contactIsPublic}
                  onChange={(event) => setContactIsPublic(event.target.checked)}
                />
                <span>Tampilkan juga di halaman depan publik</span>
              </label>
            </div>

            <div className="portal-form-actions">
              <button
                type="submit"
                className="button button--primary"
                disabled={savingContact}
              >
                {savingContact ? (
                  <LoaderCircle
                    size={17}
                    className="spinner"
                    aria-hidden="true"
                  />
                ) : editingContactId ? (
                  <Save size={17} aria-hidden="true" />
                ) : (
                  <Plus size={17} aria-hidden="true" />
                )}
                <span>
                  {savingContact
                    ? "Menyimpan..."
                    : editingContactId
                      ? "Simpan perubahan"
                      : "Tambah kontak"}
                </span>
              </button>
            </div>
          </form>

          <div className="portal-admin-list-section">
            <h2>Daftar Kontak ({contacts.length})</h2>
            {contacts.length === 0 ? (
              <p className="portal-muted-note">
                Belum ada kontak penting yang tersimpan.
              </p>
            ) : (
              <div className="portal-admin-list">
                {contacts.map((item) => (
                  <article key={item.id} className="portal-admin-item">
                    <div className="portal-admin-item-body">
                      <div className="portal-card-meta">
                        <span
                          className={`portal-badge portal-badge--cat-${item.category}`}
                        >
                          {CONTACT_CATEGORY_LABELS[item.category]}
                        </span>
                        <span className="portal-badge is-visibility">
                          {item.isPublic ? (
                            <>
                              <Eye size={12} aria-hidden="true" />
                              <span>Publik</span>
                            </>
                          ) : (
                            <>
                              <Lock size={12} aria-hidden="true" />
                              <span>Khusus warga</span>
                            </>
                          )}
                        </span>
                        <span className="portal-muted-caption">
                          Urutan #{item.sortOrder}
                        </span>
                      </div>
                      <h3>
                        {item.name} · {item.roleLabel}
                      </h3>
                      <p className="portal-contact-phone">
                        Telp: {item.phone}
                        {item.whatsapp ? ` · WA: ${item.whatsapp}` : ""}
                      </p>
                      {item.notes && (
                        <p className="portal-muted-caption">{item.notes}</p>
                      )}
                    </div>
                    <div className="portal-admin-item-actions">
                      <button
                        type="button"
                        className="button button--secondary portal-inline-btn"
                        onClick={() => startEditContact(item)}
                      >
                        <Pencil size={15} aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        className="button button--danger portal-inline-btn"
                        onClick={() =>
                          setDeleteTarget({
                            type: "contact",
                            id: item.id,
                            label: `${item.name} (${item.roleLabel})`,
                          })
                        }
                      >
                        <Trash2 size={15} aria-hidden="true" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: APLIKASI LAIN / TAUTAN */}
      {activeTab === "links" && (
        <div
          id="portal-panel-links"
          role="tabpanel"
          aria-labelledby="portal-tab-links"
          className="portal-admin-panel"
        >
          <form
            className="portal-admin-card portal-admin-form"
            onSubmit={handleSaveLink}
          >
            <div className="portal-section-head">
              <h2>
                {editingLinkId
                  ? "Ubah Tautan Layanan"
                  : "Tambah Tautan Aplikasi atau Layanan"}
              </h2>
              {editingLinkId && (
                <button
                  type="button"
                  className="button button--secondary portal-inline-btn"
                  onClick={resetLinkForm}
                >
                  <X size={15} aria-hidden="true" />
                  <span>Batal edit</span>
                </button>
              )}
            </div>

            <div className="portal-form-grid">
              <div className="portal-form-grid portal-form-grid--two">
                <div className="portal-field">
                  <label className="field-label" htmlFor="link-title-input">
                    Nama Layanan / Tautan
                  </label>
                  <input
                    id="link-title-input"
                    type="text"
                    className="form-input"
                    required
                    minLength={2}
                    maxLength={120}
                    value={linkTitle}
                    onChange={(event) => setLinkTitle(event.target.value)}
                    placeholder="Contoh: Surat Pengantar RT"
                  />
                </div>

                <div className="portal-field">
                  <label className="field-label" htmlFor="link-url-input">
                    Alamat Tautan (URL)
                  </label>
                  <input
                    id="link-url-input"
                    type="url"
                    className="form-input"
                    required
                    minLength={8}
                    maxLength={500}
                    value={linkUrl}
                    onChange={(event) => setLinkUrl(event.target.value)}
                    placeholder="https://contoh-layanan.id"
                  />
                </div>
              </div>

              <div className="portal-field">
                <label className="field-label" htmlFor="link-folder-input">
                  Folder Dokumen / Kegiatan
                </label>
                <input
                  id="link-folder-input"
                  type="text"
                  list="portal-link-folder-suggestions"
                  className="form-input"
                  maxLength={60}
                  value={linkFolderName}
                  onChange={(event) => setLinkFolderName(event.target.value)}
                  placeholder="Pilih atau ketik nama folder (mis. Idul Adha, Agustusan)"
                />
                <datalist id="portal-link-folder-suggestions">
                  {DEFAULT_LINK_FOLDERS.map((folder) => (
                    <option key={folder.name} value={folder.name} />
                  ))}
                </datalist>
              </div>

              <div className="portal-field">
                <label className="field-label" htmlFor="link-desc-input">
                  Deskripsi Singkat
                </label>
                <textarea
                  id="link-desc-input"
                  className="form-input form-textarea"
                  required
                  minLength={4}
                  maxLength={280}
                  rows={2}
                  value={linkDescription}
                  onChange={(event) => setLinkDescription(event.target.value)}
                  placeholder="Jelaskan kegunaan tautan ini untuk warga..."
                />
              </div>

              <div className="portal-form-grid portal-form-grid--two">
                <div className="portal-field">
                  <label className="field-label" htmlFor="link-category-input">
                    Kategori
                  </label>
                  <select
                    id="link-category-input"
                    className="form-input"
                    value={linkCategory}
                    onChange={(event) =>
                      setLinkCategory(event.target.value as PortalLinkCategory)
                    }
                  >
                    {LINK_CATEGORIES.map((category) => (
                      <option key={category} value={category}>
                        {LINK_CATEGORY_LABELS[category]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="portal-field">
                  <label className="field-label" htmlFor="link-icon-input">
                    Ikon Tampilan
                  </label>
                  <select
                    id="link-icon-input"
                    className="form-input"
                    value={linkIconKey}
                    onChange={(event) =>
                      setLinkIconKey(event.target.value as PortalLinkIconKey)
                    }
                  >
                    {LINK_ICON_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="portal-field">
                  <label className="field-label" htmlFor="link-mode-input">
                    Cara Membuka
                  </label>
                  <select
                    id="link-mode-input"
                    className="form-input"
                    value={linkOpenMode}
                    onChange={(event) =>
                      setLinkOpenMode(event.target.value as PortalLinkOpenMode)
                    }
                  >
                    <option value="new_tab">Buka di tab baru</option>
                    <option value="embed">Pratinjau di dalam portal</option>
                  </select>
                </div>

                <div className="portal-field">
                  <label className="field-label" htmlFor="link-order-input">
                    Urutan Tampil (0 paling atas)
                  </label>
                  <input
                    id="link-order-input"
                    type="number"
                    className="form-input"
                    min={0}
                    max={999}
                    value={linkSortOrder}
                    onChange={(event) => setLinkSortOrder(event.target.value)}
                  />
                </div>
              </div>

              <label className="portal-checkbox-row">
                <input
                  type="checkbox"
                  checked={linkIsPublic}
                  onChange={(event) => setLinkIsPublic(event.target.checked)}
                />
                <span>Tampilkan juga di halaman depan publik</span>
              </label>
            </div>

            <div className="portal-form-actions">
              <button
                type="submit"
                className="button button--primary"
                disabled={savingLink}
              >
                {savingLink ? (
                  <LoaderCircle
                    size={17}
                    className="spinner"
                    aria-hidden="true"
                  />
                ) : editingLinkId ? (
                  <Save size={17} aria-hidden="true" />
                ) : (
                  <Plus size={17} aria-hidden="true" />
                )}
                <span>
                  {savingLink
                    ? "Menyimpan..."
                    : editingLinkId
                      ? "Simpan perubahan"
                      : "Tambah tautan"}
                </span>
              </button>
            </div>
          </form>

          <div className="portal-admin-list-section">
            <h2>Daftar Aplikasi &amp; Tautan ({links.length})</h2>
            {links.length === 0 ? (
              <p className="portal-muted-note">
                Belum ada tautan aplikasi yang ditambahkan.
              </p>
            ) : (
              <div className="portal-admin-list">
                {links.map((item) => (
                  <article key={item.id} className="portal-admin-item">
                    <div className="portal-admin-item-body">
                      <div className="portal-card-meta">
                        {item.folderName && (
                          <span className="portal-badge is-folder">
                            <FolderOpen size={12} aria-hidden="true" />
                            <span>{item.folderName}</span>
                          </span>
                        )}
                        <span
                          className={`portal-badge portal-badge--cat-${item.category}`}
                        >
                          {LINK_CATEGORY_LABELS[item.category]}
                        </span>
                        <span className="portal-badge is-visibility">
                          {item.openMode === "embed"
                            ? "Pratinjau portal"
                            : "Tab baru"}
                        </span>
                        <span className="portal-badge is-visibility">
                          {item.isPublic ? (
                            <>
                              <Eye size={12} aria-hidden="true" />
                              <span>Publik</span>
                            </>
                          ) : (
                            <>
                              <Lock size={12} aria-hidden="true" />
                              <span>Khusus warga</span>
                            </>
                          )}
                        </span>
                      </div>
                      <h3>{item.title}</h3>
                      <p className="portal-admin-item-excerpt">
                        {item.description}
                      </p>
                      <p className="portal-muted-caption">
                        <ExternalLink size={12} aria-hidden="true" />{" "}
                        {getHostnameLabel(item.url)} · Urutan #{item.sortOrder}
                      </p>
                    </div>
                    <div className="portal-admin-item-actions">
                      <button
                        type="button"
                        className="button button--secondary portal-inline-btn"
                        onClick={() => startEditLink(item)}
                      >
                        <Pencil size={15} aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        className="button button--danger portal-inline-btn"
                        onClick={() =>
                          setDeleteTarget({
                            type: "link",
                            id: item.id,
                            label: item.title,
                          })
                        }
                      >
                        <Trash2 size={15} aria-hidden="true" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: MODERASI UMKM WARGA */}
      {activeTab === "umkm" && (
        <div
          id="portal-panel-umkm"
          role="tabpanel"
          aria-labelledby="portal-tab-umkm"
          className="portal-admin-panel"
        >
          <div className="portal-admin-card">
            <h2>Moderasi Lapak UMKM Warga</h2>
            <p className="portal-admin-card-desc">
              Setiap rumah warga dapat membuka lapak jualannya sendiri dari akun warga. Ketua RT dapat menyembunyikan sementara lapak yang tidak sesuai atau jika pemilik sudah pindah rumah.
            </p>
          </div>

          <div className="portal-admin-list-section">
            <div className="portal-section-head">
              <h2>Daftar Lapak Terdaftar</h2>
              <span className="portal-count-pill">{umkmShops.length} lapak</span>
            </div>

            {umkmShops.length === 0 ? (
              <div className="portal-empty-state">
                <div className="portal-empty-icon" aria-hidden="true">
                  <Store size={26} />
                </div>
                <h3>Belum ada warga yang membuka lapak</h3>
                <p>
                  Lapak yang dibuat warga dari menu Kelola Lapak Saya akan otomatis tampil di sini untuk dipantau.
                </p>
              </div>
            ) : (
              <div className="portal-admin-list">
                {umkmShops.map((shop) => {
                  const busy = moderatingShopId === shop.id;
                  return (
                    <article key={shop.id} className="portal-admin-item">
                      <div className="portal-admin-item-body">
                        <div className="portal-card-meta">
                          <span className="portal-badge">
                            {UMKM_CATEGORY_LABELS[shop.category]}
                          </span>
                          <span
                            className={`portal-badge ${
                              shop.isHiddenByChairman
                                ? "portal-badge--cat-darurat"
                                : shop.isOpen
                                  ? "is-online"
                                  : "is-maintenance"
                            }`}
                          >
                            {shop.isHiddenByChairman
                              ? "Disembunyikan RT"
                              : shop.isOpen
                                ? "Buka"
                                : "Tutup"}
                          </span>
                        </div>
                        <h3>{shop.name}</h3>
                        <p className="portal-admin-item-excerpt">
                          {shop.houseLabel} · {shop.productCount} produk · {shop.description}
                        </p>
                      </div>
                      <div className="portal-admin-item-actions">
                        {!shop.isHiddenByChairman && (
                          <Link
                            href={`/umkm/${shop.slug}`}
                            className="button button--secondary portal-inline-btn"
                          >
                            <ExternalLink size={15} aria-hidden="true" />
                            <span>Lihat lapak</span>
                          </Link>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          className={`button ${
                            shop.isHiddenByChairman
                              ? "button--primary"
                              : "button--danger"
                          } portal-inline-btn`}
                          onClick={() => handleToggleUmkmHidden(shop)}
                        >
                          {busy ? (
                            <LoaderCircle size={15} className="spinner" aria-hidden="true" />
                          ) : shop.isHiddenByChairman ? (
                            <Eye size={15} aria-hidden="true" />
                          ) : (
                            <EyeOff size={15} aria-hidden="true" />
                          )}
                          <span>
                            {shop.isHiddenByChairman
                              ? "Tampilkan lagi"
                              : "Sembunyikan"}
                          </span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Delete confirmation modal */}
      {deleteTarget && (
        <div
          className="portal-confirm-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget && !deleting) {
              setDeleteTarget(null);
            }
          }}
        >
          <div
            className="portal-confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="portal-confirm-delete-title"
          >
            <div className="portal-confirm-head">
              <div className="portal-confirm-icon" aria-hidden="true">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h2 id="portal-confirm-delete-title">Konfirmasi Hapus Data</h2>
                <p>
                  Apakah Anda yakin ingin menghapus{" "}
                  <strong>{deleteTarget.label}</strong>? Tindakan ini tidak
                  dapat dibatalkan.
                </p>
              </div>
            </div>
            <div className="portal-confirm-actions">
              <button
                type="button"
                className="button button--secondary"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
              >
                Batal
              </button>
              <button
                type="button"
                className="button button--danger"
                disabled={deleting}
                onClick={handleConfirmDelete}
              >
                {deleting ? (
                  <LoaderCircle
                    size={16}
                    className="spinner"
                    aria-hidden="true"
                  />
                ) : (
                  <Trash2 size={16} aria-hidden="true" />
                )}
                <span>{deleting ? "Menghapus..." : "Ya, hapus"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
