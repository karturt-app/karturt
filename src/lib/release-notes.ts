export type ReleaseChangeTag = "Baru" | "Perbaikan" | "Keamanan";

export interface ReleaseChangeItem {
  tag: ReleaseChangeTag;
  text: string;
}

export interface ReleaseNoteEntry {
  version: string;
  date: string;
  dateLabel: string;
  title: string;
  items: readonly ReleaseChangeItem[];
}

export const APP_VERSION = "1.2.1";
export const APP_RELEASE_DATE = "2026-12-23";
export const APP_RELEASE_DATE_LABEL = "23 Desember 2026";

export const RELEASE_NOTES: readonly ReleaseNoteEntry[] = [
  {
    version: "1.2.1",
    date: "2026-12-23",
    dateLabel: "23 Desember 2026",
    title: "Perapian Bar Atas (Header) Mobile Satu Baris",
    items: [
      {
        tag: "Perbaikan",
        text: "Merapikan tata letak tombol versi di layar HP agar diletakkan tepat di bawah nama KartuRT sehingga bar atas tetap satu baris ramping tanpa turun ke baris kedua.",
      },
    ],
  },
  {
    version: "1.2.0",
    date: "2026-12-23",
    dateLabel: "23 Desember 2026",
    title: "Kesiapan Tahun Buku 2027, Dasbor Pengurus & Penguatan Keamanan",
    items: [
      {
        tag: "Baru",
        text: "Menu resmi Buka Tahun Tagihan Baru (2027) di halaman Tarif Ketua RT dengan pratinjau kelompok tarif rumah aktif dan konfirmasi dua langkah.",
      },
      {
        tag: "Baru",
        text: "Warga kini dapat mengajukan pembayaran transfer di muka (rapel bulan mendatang) pada tahun buku aktif.",
      },
      {
        tag: "Baru",
        text: "Pilihan nominal tarif bebas ketik saat Ketua RT menambahkan nomor rumah baru, selain empat nominal cepat.",
      },
      {
        tag: "Baru",
        text: "Ringkasan kas & status RT langsung di beranda Bendahara dan Ketua RT, dilengkapi pengingat otomatis akhir tahun.",
      },
      {
        tag: "Baru",
        text: "Penanda versi aplikasi dan jendela catatan revisi (patch notes) yang dapat dibuka dari bagian atas halaman.",
      },
      {
        tag: "Perbaikan",
        text: "Penambahan cache 15 menit pada layanan cuaca agar lebih ringan dan responsif di perangkat warga.",
      },
      {
        tag: "Keamanan",
        text: "Pemindahan konfigurasi rekening bank dan kontak WA Bendahara ke variabel lingkungan, penguatan header CSP & HSTS, optimalisasi koneksi database, dan pembaruan patch keamanan Next.js.",
      },
    ],
  },
  {
    version: "1.1.0",
    date: "2026-11-14",
    dateLabel: "14 November 2026",
    title: "Login PIN Pengurus, Koreksi Pencatatan & Atmosfer Waktu WIB",
    items: [
      {
        tag: "Baru",
        text: "Masuk pengurus menggunakan username dan PIN 6 digit dengan alur pemulihan PIN yang aman.",
      },
      {
        tag: "Baru",
        text: "Tampilan editorial transparan dengan tema suasana 4 waktu WIB dan indikator cuaca RT.",
      },
      {
        tag: "Perbaikan",
        text: "Penyelarasan target penagihan laporan Ketua RT, koreksi pencatatan tarif rumah tertentu, dan pemulihan sesi aktif di halaman masuk.",
      },
    ],
  },
  {
    version: "1.0.0",
    date: "2026-10-28",
    dateLabel: "28 Oktober 2026",
    title: "Rilis Perdana KartuRT",
    items: [
      {
        tag: "Baru",
        text: "Kartu iuran tahunan warga, pengajuan pembayaran transfer, verifikasi & catat tunai Bendahara, serta pembatalan transaksi beraudit.",
      },
      {
        tag: "Baru",
        text: "Pengelolaan rumah & warga, tarif iuran, penyesuaian kewajiban, pemutihan, laporan bulanan/tahunan (A4 & CSV), serta matriks iuran per rumah.",
      },
    ],
  },
] as const;
