"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  AlertTriangle,
  Camera,
  Cctv,
  CheckCircle2,
  ExternalLink,
  ImageIcon,
  LoaderCircle,
  Lock,
  MapPin,
  MessageSquareWarning,
  RefreshCw,
  Send,
  Shield,
  Trash2,
  X,
} from "lucide-react";
import type { LiveCctvCamera, LiveCctvFeedResponse } from "@/lib/cctv/types";
import { formatPortalDateTime, isSafeHttpUrl } from "@/lib/portal/format";
import { compressUmkmImageFile } from "@/lib/umkm/image";

interface CitizenReportItem {
  id: string;
  cameraId: string | null;
  cameraName: string;
  reporter: string;
  location: string;
  description: string;
  photoData: string | null;
  hasPhoto: boolean;
  status: "baru" | "diproses" | "selesai";
  createdAt: string;
}

interface PortalReportsViewProps {
  lockedReporterName: string;
  initialCameraId?: string | null;
  cctvBaseUrl: string;
  isOfficial: boolean;
}

const STATUS_LABELS: Record<CitizenReportItem["status"], string> = {
  baru: "Baru",
  diproses: "Diproses",
  selesai: "Selesai",
};

export function PortalReportsView({
  lockedReporterName,
  initialCameraId = null,
  cctvBaseUrl,
  isOfficial,
}: PortalReportsViewProps) {
  const [reports, setReports] = useState<CitizenReportItem[]>([]);
  const [cameras, setCameras] = useState<LiveCctvCamera[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | CitizenReportItem["status"]>("all");

  // Form state
  const reporter = lockedReporterName;
  const [location, setLocation] = useState("");
  const [cameraId, setCameraId] = useState(initialCameraId ?? "");
  const [description, setDescription] = useState("");
  const [photoData, setPhotoData] = useState<string | null>(null);
  const [photoInfo, setPhotoInfo] = useState<string | null>(null);
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const [honeypot, setHoneypot] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; message: string } | null>(null);

  // Lazy photo viewer per report
  const [loadedPhotos, setLoadedPhotos] = useState<Record<string, string | null>>({});
  const [loadingPhotoId, setLoadingPhotoId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const adminCctvUrl = useMemo(() => {
    if (!isOfficial || !isSafeHttpUrl(cctvBaseUrl)) return null;
    try {
      return new URL("/admin", cctvBaseUrl).toString();
    } catch {
      return null;
    }
  }, [cctvBaseUrl, isOfficial]);

  const fetchAll = useCallback(async () => {
    const [reportsRes, camerasRes] = await Promise.all([
      fetch("/api/cctv/reports", { cache: "no-store", credentials: "same-origin" }),
      fetch("/api/cctv/cameras", { cache: "no-store", credentials: "same-origin" }),
    ]);

    const reportsJson = (await reportsRes.json().catch(() => null)) as {
      reports?: CitizenReportItem[];
      upstreamOk?: boolean;
      message?: string;
    } | null;
    const camerasJson = (await camerasRes.json().catch(() => null)) as LiveCctvFeedResponse | null;

    return {
      reports: Array.isArray(reportsJson?.reports) ? reportsJson.reports : [],
      reportsOk: reportsRes.ok && reportsJson?.upstreamOk !== false,
      reportsMessage: reportsJson?.message ?? null,
      cameras: Array.isArray(camerasJson?.cameras) ? camerasJson.cameras : [],
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((res) => {
        if (!active) return;
        setReports(res.reports);
        setCameras(res.cameras);
        if (!res.reportsOk && res.reportsMessage) {
          setLoadError(res.reportsMessage);
        }
      })
      .catch(() => {
        if (active) setLoadError("Daftar laporan warga belum dapat dimuat saat ini.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchAll]);

  async function handleRefresh() {
    setRefreshing(true);
    setLoadError(null);
    try {
      const res = await fetchAll();
      setReports(res.reports);
      setCameras(res.cameras);
      if (!res.reportsOk && res.reportsMessage) {
        setLoadError(res.reportsMessage);
      }
    } catch {
      setLoadError("Gagal menyegarkan daftar laporan.");
    } finally {
      setRefreshing(false);
    }
  }

  async function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setCompressingPhoto(true);
    setFeedback(null);
    try {
      const compressed = await compressUmkmImageFile(file);
      const kb = Math.max(1, Math.round((compressed.length * 3) / 4 / 1024));
      setPhotoData(compressed);
      setPhotoInfo(`Foto siap dikirim (~${kb} KB)`);
    } catch (err) {
      setFeedback({
        kind: "error",
        message: err instanceof Error ? err.message : "Foto belum dapat diproses.",
      });
    } finally {
      setCompressingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setFeedback(null);

    const selectedCamera = cameras.find((cam) => cam.id === cameraId);
    try {
      const response = await fetch("/api/cctv/reports", {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          cameraId: selectedCamera?.id ?? null,
          cameraName: selectedCamera
            ? `${selectedCamera.name} (${selectedCamera.location})`
            : "Laporan Umum",
          reporter: reporter.trim(),
          location: location.trim(),
          description: description.trim(),
          photoData,
          honeypot,
        }),
      });
      const result = (await response.json().catch(() => null)) as {
        report?: CitizenReportItem;
        message?: string;
      } | null;

      if (!response.ok) {
        throw new Error(result?.message ?? "Laporan belum berhasil dikirim.");
      }

      if (result?.report) {
        setReports((prev) => [result.report!, ...prev]);
        if (result.report.photoData) {
          setLoadedPhotos((prev) => ({
            ...prev,
            [result.report!.id]: result.report!.photoData,
          }));
        }
      }

      setLocation("");
      setDescription("");
      setPhotoData(null);
      setPhotoInfo(null);
      setFeedback({
        kind: "success",
        message: result?.message ?? "Laporan kamu sudah terkirim ke pengurus RT.",
      });
    } catch (err) {
      setFeedback({
        kind: "error",
        message: err instanceof Error ? err.message : "Laporan belum berhasil dikirim.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLoadPhoto(reportId: string) {
    if (reportId in loadedPhotos) return;
    setLoadingPhotoId(reportId);
    try {
      const res = await fetch(`/api/cctv/reports?id=${encodeURIComponent(reportId)}`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      const data = (await res.json().catch(() => null)) as { photoData?: string | null } | null;
      setLoadedPhotos((prev) => ({
        ...prev,
        [reportId]: typeof data?.photoData === "string" ? data.photoData : null,
      }));
    } catch {
      setLoadedPhotos((prev) => ({ ...prev, [reportId]: null }));
    } finally {
      setLoadingPhotoId(null);
    }
  }

  const filteredReports = useMemo(() => {
    if (statusFilter === "all") return reports;
    return reports.filter((item) => item.status === statusFilter);
  }, [reports, statusFilter]);

  const counts = useMemo(() => {
    return {
      all: reports.length,
      baru: reports.filter((r) => r.status === "baru").length,
      diproses: reports.filter((r) => r.status === "diproses").length,
      selesai: reports.filter((r) => r.status === "selesai").length,
    };
  }, [reports]);

  return (
    <section className="portal-module-shell" aria-labelledby="portal-lapor-title">
      <header className="portal-module-head">
        <div className="portal-module-head-copy">
          <p className="eyebrow portal-eyebrow">
            <MessageSquareWarning size={14} aria-hidden="true" />
            <span>Laporan Lingkungan &amp; Keamanan</span>
          </p>
          <h1 id="portal-lapor-title">Laporan Warga RT.05</h1>
          <p className="portal-module-subtitle">
            Ada lampu jalan mati, gangguan keamanan, atau kejadian di sekitar CCTV? Laporkan di sini biar cepat ditindaklanjuti pengurus.
          </p>
        </div>

        <div className="portal-module-head-actions">
          <Link href="/app/cctv" className="button button--secondary portal-action-btn">
            <Cctv size={16} aria-hidden="true" />
            <span>Buka CCTV</span>
          </Link>
          {adminCctvUrl && (
            <a
              href={adminCctvUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="button button--secondary portal-action-btn"
            >
              <Shield size={16} aria-hidden="true" />
              <span>Ubah status (Admin)</span>
              <ExternalLink size={14} aria-hidden="true" />
            </a>
          )}
        </div>
      </header>

      {feedback && (
        <div
          className={`portal-admin-banner ${
            feedback.kind === "success" ? "is-success" : "is-error"
          }`}
          role={feedback.kind === "error" ? "alert" : "status"}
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
            onClick={() => setFeedback(null)}
            aria-label="Tutup pesan"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Form Kirim Laporan */}
      <form className="portal-admin-card" onSubmit={handleSubmit}>
        <div>
          <h2>Kirim Laporan Baru</h2>
          <p className="portal-admin-card-desc">
            Laporan langsung tersimpan bersama catatan keamanan RT.05 dan bisa dipantau perkembangannya di bawah.
          </p>
        </div>

        <div className="portal-form-grid portal-form-grid--two">
          <div className="portal-field">
            <label htmlFor="lapor-reporter" className="lapor-locked-label">
              <span>Pelapor (akun login)</span>
              <span className="lapor-locked-tag">
                <Lock size={11} aria-hidden="true" />
                Otomatis
              </span>
            </label>
            <input
              id="lapor-reporter"
              type="text"
              className="form-input form-input--locked"
              value={reporter}
              readOnly
              aria-readonly="true"
            />
          </div>

          <div className="portal-field">
            <label htmlFor="lapor-location">Lokasi kejadian</label>
            <input
              id="lapor-location"
              type="text"
              className="form-input"
              required
              minLength={3}
              maxLength={200}
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              placeholder="Tuliskan lokasi"
            />
          </div>
        </div>

        <div className="portal-field">
          <label htmlFor="lapor-camera">Titik kamera terkait (opsional)</label>
          <select
            id="lapor-camera"
            className="form-input"
            value={cameraId}
            onChange={(event) => setCameraId(event.target.value)}
          >
            <option value="">Laporan Umum (tidak terkait kamera tertentu)</option>
            {cameras.map((cam) => (
              <option key={cam.id} value={cam.id}>
                {cam.name} · {cam.location}
              </option>
            ))}
          </select>
        </div>

        <div className="portal-field">
          <label htmlFor="lapor-desc">Keterangan / kronologi</label>
          <textarea
            id="lapor-desc"
            className="form-input form-textarea"
            required
            minLength={5}
            maxLength={2000}
            rows={3}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Ceritakan singkat kejadiannya, jam berapa, dan hal yang perlu dicek pengurus."
          />
        </div>

        <div className="portal-field">
          <label htmlFor="lapor-photo">Foto bukti (opsional)</label>
          <div className="umkm-photo-uploader">
            <input
              ref={fileInputRef}
              id="lapor-photo"
              type="file"
              accept="image/*"
              className="umkm-file-input-hidden"
              onChange={handlePhotoChange}
            />
            <div className="umkm-photo-controls">
              <button
                type="button"
                className={`button button--secondary umkm-photo-pick-btn${compressingPhoto ? " is-busy" : ""}`}
                onClick={() => fileInputRef.current?.click()}
                disabled={compressingPhoto}
              >
                <Camera size={16} aria-hidden="true" />
                <span>{compressingPhoto ? "Mengompres foto..." : photoData ? "Ganti foto" : "Pilih foto dari HP"}</span>
              </button>
              {photoData && (
                <button
                  type="button"
                  className="button button--danger portal-inline-btn"
                  onClick={() => {
                    setPhotoData(null);
                    setPhotoInfo(null);
                  }}
                >
                  <Trash2 size={15} aria-hidden="true" />
                  <span>Hapus foto</span>
                </button>
              )}
            </div>
            {photoInfo && <p className="umkm-photo-status">{photoInfo}</p>}
            {photoData && (
              <div className="umkm-photo-preview-wrap">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photoData} alt="Pratinjau foto laporan" className="umkm-photo-preview" />
              </div>
            )}
          </div>
        </div>

        <div className="honeypot" aria-hidden="true">
          <label htmlFor="lapor-website">Website</label>
          <input
            id="lapor-website"
            tabIndex={-1}
            autoComplete="off"
            value={honeypot}
            onChange={(event) => setHoneypot(event.target.value)}
          />
        </div>

        <div className="portal-form-actions">
          <button
            type="submit"
            className="button button--primary"
            disabled={submitting || !reporter.trim() || !location.trim() || !description.trim()}
          >
            {submitting ? (
              <LoaderCircle size={17} className="spinner" aria-hidden="true" />
            ) : (
              <Send size={16} aria-hidden="true" />
            )}
            <span>{submitting ? "Mengirim laporan..." : "Kirim laporan"}</span>
          </button>
        </div>
      </form>

      {/* Daftar Laporan Masuk */}
      <section className="portal-section" aria-labelledby="lapor-list-title">
        <div className="portal-section-head">
          <h2 id="lapor-list-title">Riwayat Laporan Warga</h2>
          <button
            type="button"
            className="button button--secondary portal-inline-btn"
            onClick={handleRefresh}
            disabled={refreshing}
          >
            <RefreshCw size={15} className={refreshing ? "spinner" : undefined} aria-hidden="true" />
            <span>{refreshing ? "Memuat..." : "Segarkan"}</span>
          </button>
        </div>

        <div className="portal-filter-bar" role="group" aria-label="Filter status laporan">
          {(["all", "baru", "diproses", "selesai"] as const).map((key) => (
            <button
              key={key}
              type="button"
              className={`portal-filter-pill${statusFilter === key ? " is-active" : ""}`}
              aria-pressed={statusFilter === key}
              onClick={() => setStatusFilter(key)}
            >
              <span>{key === "all" ? "Semua" : STATUS_LABELS[key]}</span>
              <span className="portal-pill-count">{counts[key]}</span>
            </button>
          ))}
        </div>

        {loadError && (
          <div className="portal-admin-banner is-error" role="alert">
            <div className="portal-admin-banner-copy">
              <AlertTriangle size={18} aria-hidden="true" />
              <span>{loadError}</span>
            </div>
          </div>
        )}

        {loading ? (
          <div className="cctv-native-loading-box" role="status">
            <LoaderCircle size={22} className="spinner" aria-hidden="true" />
            <span>Memuat laporan warga...</span>
          </div>
        ) : filteredReports.length > 0 ? (
          <div className="portal-info-list">
            {filteredReports.map((item) => {
              const photoLoaded = item.id in loadedPhotos;
              const photoSrc = loadedPhotos[item.id] ?? item.photoData;
              const statusBadgeClass =
                item.status === "selesai"
                  ? "is-online"
                  : item.status === "diproses"
                    ? "is-maintenance"
                    : "portal-badge--cat-darurat";

              return (
                <article key={item.id} className="portal-info-card">
                  <div className="portal-card-meta">
                    <span className={`portal-badge ${statusBadgeClass}`}>
                      {STATUS_LABELS[item.status]}
                    </span>
                    <span className="portal-badge">{item.cameraName}</span>
                    <time dateTime={item.createdAt}>
                      {formatPortalDateTime(item.createdAt)}
                    </time>
                  </div>

                  <h3 className="lapor-item-reporter">{item.reporter}</h3>
                  <p className="cctv-native-card-loc">
                    <MapPin size={13} aria-hidden="true" />
                    <span>{item.location}</span>
                  </p>
                  <p className="portal-info-body">{item.description}</p>

                  {item.hasPhoto && !photoSrc && !photoLoaded && (
                    <div>
                      <button
                        type="button"
                        className="button button--secondary portal-inline-btn"
                        disabled={loadingPhotoId === item.id}
                        onClick={() => handleLoadPhoto(item.id)}
                      >
                        {loadingPhotoId === item.id ? (
                          <LoaderCircle size={15} className="spinner" aria-hidden="true" />
                        ) : (
                          <ImageIcon size={15} aria-hidden="true" />
                        )}
                        <span>{loadingPhotoId === item.id ? "Memuat foto..." : "Lihat foto bukti"}</span>
                      </button>
                    </div>
                  )}

                  {photoSrc && (
                    <div className="lapor-photo-box">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={photoSrc} alt={`Foto laporan ${item.reporter}`} className="lapor-photo-img" />
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <div className="portal-empty-state">
            <div className="portal-empty-icon" aria-hidden="true">
              <MessageSquareWarning size={26} />
            </div>
            <h3>Belum ada laporan di kategori ini</h3>
            <p>
              {reports.length === 0
                ? "Semoga lingkungan RT.05 aman terus. Kalau ada hal yang perlu dilaporkan, isi formulir di atas."
                : "Coba pilih status lain atau tampilkan semua laporan."}
            </p>
          </div>
        )}
      </section>
    </section>
  );
}
