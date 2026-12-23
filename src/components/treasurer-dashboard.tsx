import Link from "next/link";
import { ArrowRight, Banknote, Clock3, Home, ReceiptText, ChartPie } from "lucide-react";
import type { TreasurerPaymentRequest } from "@/lib/billing/treasurer-payment-requests";
import type { OfficialDashboardSummary } from "@/lib/reports/official-dashboard-summary";

const rupiah = (amount: number) => new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
}).format(amount);

const requestDate = (value: Date) => new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
}).format(value);

const monthNames = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

function periodName(period: string) {
  const [year, month] = period.split("-").map(Number);
  return `${monthNames[month - 1]} ${year}`;
}

export function TreasurerDashboard({
  requests,
  summary = null,
}: {
  requests: TreasurerPaymentRequest[];
  summary?: OfficialDashboardSummary | null;
}) {
  const pendingTotal = requests.reduce((sum, item) => sum + item.totalAmount, 0);

  return (
    <section className="treasurer-area" aria-labelledby="treasurer-title">
      <div className="treasurer-heading">
        <p className="eyebrow">RUANG BENDAHARA</p>
        <h1 id="treasurer-title">Antrean pembayaran</h1>
        <p>Periksa permintaan warga dan konfirmasi setelah transfer diterima.</p>
      </div>

      {summary && (
        <section className="official-summary-grid" aria-label="Ringkasan kas RT">
          <article className="official-summary-card">
            <span className="official-summary-label">Diterima · {summary.currentMonthLabel}</span>
            <strong className="official-summary-value">{rupiah(summary.currentMonthReceived)}</strong>
            <span className="official-summary-sub">
              Realisasi {summary.currentMonthRealizationPct}% dari target bulan ini
            </span>
          </article>

          <Link className="official-summary-card official-summary-card--link" href="/app/laporan">
            <span className="official-summary-label">Tunggakan lewat jatuh tempo</span>
            <strong className={`official-summary-value${summary.overdueTotalAmount > 0 ? " is-alert" : ""}`}>
              {rupiah(summary.overdueTotalAmount)}
            </strong>
            <span className="official-summary-sub">
              {summary.overdueHouseholdCount} rumah · {summary.overduePeriodCount} periode
            </span>
          </Link>

          <article className="official-summary-card">
            <span className="official-summary-label">Menunggu konfirmasi</span>
            <strong className="official-summary-value">{requests.length} pengajuan</strong>
            <span className="official-summary-sub">
              {requests.length > 0 ? `Total ${rupiah(pendingTotal)}` : "Antrean bersih"}
            </span>
          </article>
        </section>
      )}

      <div className="treasurer-queue-heading">
        <h2>Menunggu konfirmasi</h2>
        <span className="treasurer-count" aria-label={`${requests.length} permintaan menunggu`}>
          {requests.length}
        </span>
      </div>

      {requests.length === 0 ? (
        <div className="treasurer-empty" role="status">
          <ReceiptText size={26} aria-hidden="true" />
          <p>Tidak ada permintaan pembayaran yang menunggu.</p>
        </div>
      ) : (
        <ol className="treasurer-queue">
          {requests.map((request) => (
            <li key={request.requestCode}>
              <Link className="treasurer-request-card" href={`/app/bendahara/${request.requestCode}`}>
                <div className="treasurer-request-topline">
                  <span className="treasurer-request-code">{request.requestCode}</span>
                  <span className="treasurer-pending-label"><Clock3 size={16} aria-hidden="true" /> Menunggu</span>
                </div>
                <h3>{request.residentName}</h3>
                <p className="treasurer-house"><Home size={17} aria-hidden="true" /> Rumah {request.houseNumber}</p>
                <div className="treasurer-request-meta">
                  <span>Diajukan</span>
                  <time dateTime={request.createdAt.toISOString()}>{requestDate(request.createdAt)}</time>
                </div>
                <div className="treasurer-request-periods">
                  <span>{request.items.length} bulan</span>
                  <strong>{request.items.map((item) => periodName(item.period)).join(", ")}</strong>
                </div>
                <div className="treasurer-request-total">
                  <span>Total</span>
                  <strong>{rupiah(request.totalAmount)}</strong>
                </div>
                <span className="treasurer-open-link">Lihat rincian <ArrowRight size={18} aria-hidden="true" /></span>
              </Link>
            </li>
          ))}
        </ol>
      )}

      <nav className="treasurer-quick-actions" aria-label="Tindakan bendahara lainnya">
        <Link className="button button--secondary" href="/app/bendahara/tunai">
          <Banknote size={18} aria-hidden="true" /> Catat tunai
        </Link>
        <Link className="button button--secondary" href="/app/bendahara/riwayat">
          <ReceiptText size={18} aria-hidden="true" /> Riwayat transaksi
        </Link>
        <Link className="button button--secondary" href="/app/laporan">
          <ChartPie size={18} aria-hidden="true" /> Laporan
        </Link>
      </nav>
    </section>
  );
}
