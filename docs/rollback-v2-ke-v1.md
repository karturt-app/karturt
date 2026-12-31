# Panduan Backup & Rollback Portal RT.05 (`v2.0.0` → `v1.2.1`)

Dokumen ini menjadi pegangan cepat apabila pembaruan **Portal RT.05 v2.0.0** mengalami kendala setelah naik live dan perlu dikembalikan ke **KartuRT v1.2.1** yang sedang digunakan warga.

---

## 1. Titik Backup Resmi `v1.2.1` (Sudah Dibuat Lokal)

| Lapisan Backup | Lokasi / Nama | Commit SHA |
|---|---|---|
| Branch `main` (sebelum merge v2) | `main` | `03c344113ee8e47bf875fc5f0f6dd42a7988876f` |
| Branch cadangan lokal | `backup/v1.2.1-pre-portal-v2` | `03c344113ee8e47bf875fc5f0f6dd42a7988876f` |
| Tag cadangan lokal | `v1.2.1-pre-v2-backup` | `03c344113ee8e47bf875fc5f0f6dd42a7988876f` |
| Arsip offline Git Bundle (di luar repo) | `D:\!AGY\backups\karturt-v1.2.1-backup-2026-12-31.bundle` | `03c344113ee8e47bf875fc5f0f6dd42a7988876f` |

Catatan: arsip offline berada di luar repository sehingga tetap aman meskipun folder proyek berubah atau terhapus.

---

## 2. Mengapa Rollback Aman Walau Migrasi `0019` Sudah Dijalankan

Migrasi `drizzle/0019_portal_rt05_hub.sql` hanya **menambah 7 tabel baru yang terpisah**:
- `portal_settings`
- `portal_announcements`
- `portal_contacts`
- `portal_links`
- `umkm_shops`
- `umkm_products`
- `push_subscriptions`

Migrasi `0019` **tidak mengubah, menghapus, atau menimpa** tabel keuangan `v1.2.1` (`rt_units`, `rt_settings`, `households`, `billing_years` termasuk tahun **2027**, `fee_rates`, `monthly_dues`, `payments`, `app_accounts`, dan `audit_events`).

Artinya, jika aplikasi dikembalikan ke `v1.2.1`, seluruh fitur iuran dan pembayaran tetap berjalan normal tanpa perlu menghapus tabel baru ataupun kehilangan data transaksi.

---

## 3. Backup Database Wajib Sebelum Migrasi Produksi

Sebelum menjalankan migrasi `0019` di Neon produksi:

1. **Buat branch backup di Neon Console** dari branch produksi aktif, beri nama `backup-pre-v2-2026-12-31`.
2. *(Opsional tambahan)* Ambil dump logis `pg_dump` di luar folder repository:
   ```powershell
   pg_dump "$PRODUCTION_DATABASE_URL" --format=custom --no-owner --no-privileges --file="D:\!AGY\backups\karturt-prod-pre-v2-2026-12-31.dump"
   ```
   Jangan pernah menyimpan berkas `.dump` atau URL koneksi produksi di dalam repository Git.

---

## 4. Cara Rollback Cepat Jika Versi Baru Bermasalah

### A. Rollback Aplikasi Tercepat via Vercel (sekitar 30 detik)
1. Buka dashboard **Vercel** proyek KartuRT produksi → tab **Deployments**.
2. Cari deployment **`v1.2.1`** terakhir yang berstatus **Ready** (commit `03c3441`).
3. Klik menu titik tiga (`…`) → pilih **Instant Rollback** (atau **Promote to Production**).
4. Konfirmasi. Dalam hitungan detik, warga kembali membuka versi `v1.2.1` yang stabil.

### B. Rollback Kode Git (Jika Perlu Mengembalikan Branch `main`)
1. Buat revert atau arahkan ulang lewat PR aman dari branch cadangan `backup/v1.2.1-pre-portal-v2` (tag `v1.2.1-pre-v2-backup`).
2. Hindari `git push --force` ke `main`.
3. Jika repository lokal rusak total, pulihkan dari bundle offline:
   ```powershell
   git clone "D:\!AGY\backups\karturt-v1.2.1-backup-2026-12-31.bundle" "D:\!AGY\karturt-v1-restore"
   ```

### C. Rollback Database (Hanya Jika Benar-Benar Diperlukan)
- **Untuk rollback aplikasi biasa:** **biarkan** 7 tabel v2 tetap ada (tidak perlu `DROP TABLE`), karena `v1.2.1` tidak membacanya.
- **Jika perlu memulihkan kondisi tepat sebelum migrasi:** restore dari branch backup Neon `backup-pre-v2-2026-12-31` atau file `.dump` yang disimpan di luar repo. Jangan menghapus data transaksi baru yang terlanjur masuk sebelum memeriksa dengan Bendahara.
