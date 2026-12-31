# Panduan Persiapan Alamat Tetap CCTV RT.05 (Named Tunnel)

> **Status: Belum dilaksanakan (panduan persiapan).**
> Dokumen ini hanya berisi rencana dan langkah operasional untuk tahap berikutnya.
> Jangan menjalankan perubahan di STB, Cloudflare, DNS, atau D1 sebelum ada persetujuan terpisah dari Ard dan pengurus RT.

---

## 1. Tujuan & Perbandingan

Saat ini siaran kamera uji di STB `pos-cctv-01` melewati **Cloudflare Quick Tunnel** yang menghasilkan alamat sementara (`*.trycloudflare.com`). Setiap kali STB mati lampu atau restart, alamat berubah dan harus diperbarui manual di Admin CCTV.

| Aspek | Quick Tunnel (Saat Ini) | Named Tunnel (Target) |
|---|---|---|
| Alamat siaran | Berubah setiap reboot STB | Tetap (mis. `https://cctv.<domain-rt>.my.id`) |
| Pembaruan setelah mati lampu | Harus salin URL baru ke Admin CCTV | Tidak perlu ubah URL selama internet & listrik pulih |
| Akses keamanan | Mengandalkan URL acak | Bisa ditambah aturan akses / token / pembatasan jaringan |
| Ketersediaan | Bergantung layanan sementara Cloudflare | Lebih stabil untuk jangka panjang |

> **Penting:** Alamat tetap **tidak** mengatasi listrik mati, gangguan internet rumah, kabel LAN lepas, atau cacat encoder kamera uji `.107`. Alamat tetap hanya menghilangkan pekerjaan ganti URL setiap kali STB restart.

---

## 2. Pemisahan Arsitektur (Jangan Matikan Upstream Lama)

1. **Stream Video (yang akan memakai Named Tunnel):**
   Kamera RT → MediaMTX di STB `pos-cctv-01` (`:8888`) → `cloudflared` Named Tunnel → subdomain tetap.
2. **Metadata Kamera & Laporan Warga (tetap di Cloudflare Pages + D1):**
   Portal RT.05 (`/api/cctv/cameras` dan `/api/cctv/reports`) masih membaca dan menyimpan daftar kamera serta laporan ke upstream `cctv-perumnas2.pages.dev` (D1 `cctv-perumnas2-db`). **Jangan mematikan repo/deployment lama** sebelum seluruh penyimpanan kamera & laporan dipindah native ke database Portal RT.05.

---

## 3. Prasyarat Sebelum Eksekusi

- Domain milik pengurus (mis. domain `.my.id` yang sudah dikelola di Cloudflare DNS).
- Hak akses Cloudflare Zero Trust (Tunnels) & DNS pada domain tersebut.
- Konfirmasi nama subdomain bersama pengurus (mis. `cctv.<domain>`).
- Jadwal jendela pemeliharaan saat pengurus siap menguji langsung dari HP.
- **Aturan MediaMTX tetap dikunci:**
  - Tetap **SD saja** untuk kamera uji `.107` (jangan aktifkan HD+SD bersamaan).
  - Transport kamera `.107` tetap **UDP**.
  - `cctv-watchdog` HLS polling tetap **DISABLED & INACTIVE**.
- Jangan pernah menulis token tunnel, sandi SSH, kredensial RTSP, atau kunci privat di kode, git, atau chat.

---

## 4. Rencana Pembatasan Akses Siaran

Karena subdomain tetap mudah diingat/ditebak dibanding URL acak, siapkan salah satu pengaman sebelum dibuka luas:

1. **Opsi ringan (tahap uji terbatas):** path stream acak non-default + header CORS dibatasi ke origin Portal RT.05. (Catatan: ini bukan otentikasi penuh.)
2. **Opsi direkomendasikan (produksi warga):** proxy/token singkat dari server Portal RT.05 yang memverifikasi sesi login warga aktif sebelum mengakses playlist/segmen HLS, atau Cloudflare Access / Workers dengan token berbatas waktu.
3. Jangan biarkan port SSH (`22`) atau RTSP (`554`) diekspos ke internet publik.

---

## 5. Gambaran Langkah Teknis (Hanya Saat Sudah Diizinkan)

1. **Cadangkan konfigurasi aktif di STB:**
   ```bash
   cp /opt/mediamtx/mediamtx.yml /opt/mediamtx/mediamtx.yml.bak-pre-named-$(date +%F)
   systemctl status quicktunnel --no-pager > /tmp/quicktunnel-status.bak
   ```
2. **Buat Named Tunnel** di Cloudflare Zero Trust (via dashboard atau `cloudflared tunnel login` + `cloudflared tunnel create rt05-cctv`).
3. **Atur rute publik (Public Hostname):** arahkan subdomain tetap ke layanan lokal HTTP MediaMTX `http://127.0.0.1:8888`.
4. **Simpan kredensial tunnel secara aman di STB** (permission `600`, milik root/user layanan). Jangan salin isi kredensial ke repo.
5. **Jalankan layanan baru paralel sementara** (atau uji dengan `--config` terpisah) sebelum menonaktifkan `quicktunnel`, agar jalur lama tetap siap dipakai kembali bila terjadi kendala.
6. **Validasi MediaMTX jika ada perubahan konfigurasi:**
   ```bash
   /opt/mediamtx/mediamtx --validate-conf /tmp/calon.yml
   ```

---

## 6. Verifikasi Berlapis Sebelum & Sesudah Pengalihan

Selalu gunakan **`-L`** pada `curl` karena MediaMTX mengembalikan HTTP `302` sebelum playlist.

1. **HLS lokal di STB:**
   ```bash
   curl -sL -m 15 http://127.0.0.1:8888/cam1_uji_sd/index.m3u8 | head -8
   ```
   Harus mengembalikan `#EXTM3U` dan daftar segmen.
2. **HLS lewat subdomain tetap:**
   ```bash
   curl -sL -m 15 "https://<subdomain-tetap>/cam1_uji_sd/index.m3u8" | head -8
   ```
   Periksa juga 1 file segmen `.mp4`/`.m4s` (HTTP `200`, bukan `403`/`530`).
   *Catatan:* respons `404` pada root origin `/` **tidak** berarti tunnel rusak; verifikasi selalu dilakukan pada path playlist dan segmen.
3. **Perbarui kolom `sub_stream_url`** pada `cam-01` lewat halaman **Admin CCTV** setelah tes curl berhasil. Jangan ubah kode Portal RT.05.
4. **Uji pemutaran nyata** di `/app/cctv` (Android + iPhone/desktop): cek mulai putar, tombol layar penuh, tutup layar penuh, dan tombol Segarkan.

---

## 7. Daftar Uji Pasca-Reboot (Bersama Pengurus)

Lakukan uji restart terkendali pada waktu yang disetujui:
- [ ] Reboot STB `pos-cctv-01` dan catat waktu hingga service `mediamtx` dan service tunnel kembali `active`.
- [ ] Pastikan subdomain tetap langsung mengembalikan `#EXTM3U` tanpa mengubah URL di Admin CCTV.
- [ ] Pastikan warga dapat memutar ulang di `/app/cctv` setelah menekan **Segarkan** / **Putar Live**.
- [ ] Konfirmasi kamera tidak menampilkan status `Live` palsu saat kabel/power dilepas uji.

---

## 8. Prosedur Kembali (Rollback)

Jika Named Tunnel bermasalah:
1. Hentikan/nonaktifkan service Named Tunnel sementara.
2. Pastikan `quicktunnel` kembali aktif dan baca URL terbaru dari `/opt/mediamtx/tunnel-url.txt`.
3. Verifikasi `curl -sL -m 15 "<tunnel-url>/cam1_uji_sd/index.m3u8" | head -8`.
4. Kembalikan `sub_stream_url` `cam-01` di **Admin CCTV** ke URL `quicktunnel` yang aktif.
5. Jika sempat mengubah konfigurasi MediaMTX, pulihkan dari `/opt/mediamtx/mediamtx.yml.bak-pre-named-<tanggal>`, validasi dengan `--validate-conf`, lalu restart `mediamtx`.
