# Handover Operasional CCTV RT.05 (STB + MediaMTX + Tunnel + Portal RT.05)

> Dipindahkan & disesuaikan dari `D:\!AGY\CCTV-Perumnas2\HANDOVER-OPS.md` pada 2026-12-25.
> Status: **STB stabil, player native terintegrasi di Portal RT.05 (`karturt` v2, branch `feat/v2-portal-rt05`), 1 kamera contoh bermasalah di encoder.**
> Untuk: AI agent / pengurus berikutnya di repo `karturt`. Baca file ini dulu sebelum utak-atik CCTV, STB, MediaMTX, atau tunnel.

---

## 1. Arsitektur Saat Ini (Bridge Portal RT.05 + Upstream D1)

```text
Kamera uji .107 (HIipCamera generik, single-encoder)
   │ RTSP UDP :554 (/onvif2 = SD 640x360)
   ▼
STB pos-cctv-01 (.106, Armbian, MediaMTX v1.21.3) ── HLS :8888 ──► cloudflared Quick Tunnel
   │                                                                     │
   │ log: /var/log/mediamtx.log                                         ▼
   │                                              https://<url-tunnel-aktif>.trycloudflare.com
   │                                              /cam1_uji_sd/index.m3u8
   ▼                                                                     ▼
RTSP langsung (VLC)                                        Portal RT.05 (karturt, /app/cctv)
rtsp://admin:<sandi-rtsp>@192.168.77.107:554/onvif2        CctvLivePlayer + hls.js (native)
                                                                         ▲
                                                                         │ GET /api/cameras & GET/POST /api/reports
                                                           Upstream lama: cctv-perumnas2.pages.dev
                                                           (Cloudflare Pages + D1 cctv-perumnas2-db)
```

> **Penting — Jangan matikan upstream lama dulu:**
> Saat ini di `karturt`, route `src/app/api/cctv/cameras/route.ts` dan `src/app/api/cctv/reports/route.ts` masih mengambil daftar kamera dan laporan dari `portal.settings.cctvUrl` (default `DEFAULT_CCTV_URL = "https://cctv-perumnas2.pages.dev"` di `src/lib/portal/service.ts`). Jadi **Cloudflare Pages + D1 `cctv-perumnas2-db` tetap harus aktif** sampai penyimpanan kamera & laporan dipindah native ke Neon PostgreSQL di `karturt`.

**Di mana mengganti URL tunnel sekarang:**
- **URL stream kamera (`cam-01`):** lewat `https://cctv-perumnas2.pages.dev/admin` (bisa dibuka dari tombol **Admin CCTV** di halaman `/app/cctv` khusus pengurus) → ubah kolom `sub_stream_url`. Tidak perlu redeploy kode.
- **Host upstream CCTV di `karturt`:** Ketua RT bisa mengubah `portal.settings.cctvUrl` lewat `/app/portal-admin?tab=cctv`.

Peran tiap lapis:
- **Kamera .107** = contoh/dummy uji webapp. JANGAN jadi patokan beli 6–8 unit. Encoder-nya cacat (bukti di §4).
- **STB .106** = streamer passthrough saja (bukan perekam, bukan transcode). Sehat.
- **Tunnel** = Quick Tunnel (URL ganti tiap STB reboot). Untuk produksi ganti Named Tunnel + domain `.my.id`.
- **Portal RT.05 (`karturt`)** = antarmuka utama warga & pengurus untuk nonton live CCTV (`/app/cctv`) dan laporan warga (`/app/lapor`).

---

## 2. Inventaris Pasti (Hasil Verifikasi — Jangan Tebak)

| Item | Nilai |
|---|---|
| STB | `pos-cctv-01`, `192.168.77.106/24` statik, gateway `192.168.77.1`, Armbian bookworm arm64 |
| STB login | `root@192.168.77.106` / sandi `[disimpan-di-secret-lokal]` (bukan di repo) |
| MediaMTX | v1.21.3 arm64, `/opt/mediamtx/mediamtx.yml`, service `mediamtx` active |
| `cloudflared` | v2026.11.0, service `quicktunnel` active |
| URL tunnel aktif | Tercatat di `/opt/mediamtx/tunnel-url.txt` di STB (terakhir diketahui: `https://webcams-hours-inherited-liberal.trycloudflare.com` — selalu cek ulang via STB) |
| HLS SD lokal | `http://192.168.77.106:8888/cam1_uji_sd/index.m3u8` |
| HLS SD tunnel | `<tunnel>/cam1_uji_sd/index.m3u8` |
| Kamera uji | `192.168.77.107`, MAC `4c:b0:08:28:68:e8`, HIipCamera generik (label `IPD-13AK2-3.6`, ID `6108806980`) |
| RTSP SD | `rtsp://admin:<sandi-rtsp>@192.168.77.107:554/onvif2` (UDP, Digest, password tanpa `@`) |
| RTSP HD | `.../onvif1` 1080p — SUDAH DIHAPUS dari MediaMTX (single-encoder, HD+SD bareng = hancur) |
| Upstream API lama | `https://cctv-perumnas2.pages.dev`, repo arsip `D:\!AGY\CCTV-Perumnas2`, branch `main` |
| D1 upstream lama | `cctv-perumnas2-db`, binding `DB`; kamera uji = `cam-01`, `sub_stream_url` = URL tunnel SD, `stream_url` = `null` |
| Portal RT.05 (`karturt`) | `/app/cctv`, `/api/cctv/cameras`, `/api/cctv/reports`, `src/components/cctv-live-player.tsx`, `src/components/portal-cctv-view.tsx`, `src/lib/cctv/hls-utils.ts` |
| Watchdog | `cctv-watchdog` DISABLED + INACTIVE — **JANGAN dinyalakan** (tiap poll reset muxer = badai `reordered`) |

Config MediaMTX yang dikunci (1 source, SD-only, global HLS):
- `hlsVariant: fmp4`, `hlsSegmentDuration: 2s`, `hlsSegmentCount: 30`, `hlsMuxerCloseAfter: 60s`
- Backup di STB: `/opt/mediamtx/mediamtx.yml.bak-2026-12-07` (`lowLatency` lama), `.bak-seg6` (dual lama), `.bak-sd`, `.bak-dual`
- Validasi WAJIB sebelum restart: `/opt/mediamtx/mediamtx --validate-conf <file>` (v1.21.3 menolak field tak dikenal, mis. `rtspTransport` global / `hlsTracks`)

> **Kredensial:** Tidak ada password/token asli di file ini. Semua kredensial STB, RTSP, dan Admin CCTV tersimpan di secret lokal / Cloudflare Pages secrets (`[disimpan-di-secret-lokal]`).

---

## 3. Status Parity Player di `karturt` & Riwayat Stabilisasi

### Patch stabilitas yang SUDAH aktif di `karturt`
Audit kode `src/components/cctv-live-player.tsx`, `src/components/portal-cctv-view.tsx`, dan `src/lib/cctv/hls-utils.ts` menunjukkan seluruh setelan anti-loop reconnect untuk segmen 6 detik kamera uji sudah terpasang:
- `lowLatencyMode: false`, `enableWorker: true`
- `liveSyncDurationCount: 3`, `liveMaxLatencyDurationCount: 12`
- `maxBufferLength: 36`, `maxMaxBufferLength: 72`, `backBufferLength: 30`
- Timeout `onWaiting` = `8000` ms (tidak panik menampilkan *Menyambung ulang...* saat jeda kecil tunnel)
- `stripHlsQueryParams` membuang `_HLS_msn`, `_HLS_part`, `_HLS_skip` agar Quick Tunnel tidak hang
- `sanitizeMediaMtxPlaylist` membuang tag LL-HLS (`#EXT-X-SERVER-CONTROL`, `#EXT-X-PART-INF`, `#EXT-X-PART:`, `#EXT-X-PRELOAD-HINT`) dan tag sebelum `#EXT-X-GAP`, sambil **mempertahankan URI segmen** agar tidak memicu loop 404
- Dynamic `import("hls.js")` (hemat bundle awal)
- Single-stream lock: player grid otomatis di-pause saat modal fullscreen kamera yang sama terbuka (`paused={fullscreenCameraId === camera.id}`) atau saat tab disembunyikan (`visibilitychange`)

### Catatan optimasi minor (opsional nanti)
- Di `src/components/cctv-live-player.tsx`, state `wibClock` masih berdetak tiap 1 detik di dalam komponen player. Di repo arsip `CCTV-Perumnas2`, jam ini sempat dipisah ke `<WibClock />` agar seluruh player tidak ikut re-render tiap detik — bisa dirapikan kapan-kapan bila diperlukan.

### Riwayat penting di STB & kamera (ringkasan)
1. STB selesai dikonfigurasi: hostname `pos-cctv-01`, timezone `Asia/Jakarta`, IP statik `.106`, `log2ram`, MediaMTX, `cloudflared`, SSH headless aman pasca-reboot.
2. Dual HD+SD pada kamera `.107` terbukti hancur (12–21 RTP lost + muxer destroyed); HD atau SD sendirian bersih → dikunci **SD-only**.
3. Adaptor kamera sempat diganti 12V/8A; drop berkurang tapi error inti tetap → vonis encoder, bukan power.
4. Segmen HLS sempat 18 byte / 404 (muxer reset), pulih setelah config segmen 2s + window 30 segmen (segmen normal ~197 KB).
5. `hlsVariant` di STB dipindah dari `lowLatency` ke `fmp4` (2026-12-07) untuk menghilangkan warning part duration 200ms→300ms pada iOS/Safari.

---

## 4. Vonis Encoder Kamera `.107` (Baca Sebelum Diagnosa Ulang)

- `invalid FU-A packet (non-starting)` berulang = kamera salah memotong frame dari pabrikannya.
- `unable to extract DTS: too many reordered frames (59)` = timestamp acak, MediaMTX tidak bisa potong segmen → `muxer destroyed`.
- 95 menit 0 penonton = bersih total. Begitu ada penonton buka session = langsung muncul error. Kabel rusak tidak mengenal jumlah penonton.
- RTSP langsung ke VLC lancar + Yoosee P2P lancar = keduanya toleran timestamp acak; MediaMTX ketat. Ini bukti sumber masalahnya ada di encoder kamera.
- Pindah ke WiFi tidak akan menyembuhkan (rusak sebelum paket dikirim; WiFi justru menambah jitter).
- Unit ini hanya contoh uji webapp. Untuk produksi: gunakan kamera PoE beneran + NVR (NVR toleran timestamp acak).

---

## 5. SOP & Aturan Pantang Dilanggar

1. **Ganti URL tunnel setelah STB reboot:** `cat /opt/mediamtx/tunnel-url.txt` → update `sub_stream_url` `cam-01` via **Admin CCTV** (`https://cctv-perumnas2.pages.dev/admin`). Jangan edit kode.
2. **Test berlapis (4 lapis):**
   1. RTSP langsung di VLC (`rtsp://admin:<sandi-rtsp>@192.168.77.107:554/onvif2`)
   2. HLS lokal di STB (`curl -sL`)
   3. HLS lewat URL tunnel publik (`curl -sL`)
   4. Portal RT.05 `/app/cctv`
   Perbaiki hanya lapis yang gagal.
3. **Jangan buka HD+SD bareng** di kamera contoh `.107`. Jangan mount 2 `CctvLivePlayer` aktif bersamaan untuk 1 kamera yang sama.
4. **Jangan nyalakan `cctv-watchdog`** HLS-polling di STB untuk kamera langsung (hanya boleh nanti saat tarik dari NVR).
5. **`curl` ke HLS MediaMTX wajib pakai `-L`** (karena MediaMTX membalas HTTP 302). Tanpa `-L` terlihat kosong padahal sehat.
6. **Deploy config MediaMTX via SFTP + `--validate-conf` + backup `.bak`**, jangan pakai base64-heredoc (rawan terpotong/duplikat).
7. **Password RTSP tanpa karakter `@`** (kalau terpaksa ada `@`, harus `%40`, namun merusak cache session Digest).
8. **Transport kamera `.107` wajib UDP.** Memaksa TCP menghasilkan `405` / `server wants UDP`.

---

## 6. Perintah Cepat Operasional STB (`ssh root@192.168.77.106`)

```bash
# Status service, uptime, dan URL tunnel aktif
systemctl is-active mediamtx quicktunnel; uptime; cat /opt/mediamtx/tunnel-url.txt

# Cek log & perubahan URL quicktunnel
journalctl -u quicktunnel -n 30 --no-pager

# Cek log MediaMTX + hitung error encoder/muxer
tail -30 /var/log/mediamtx.log
grep -c "RTP packet lost\|reordered frames\|muxer.*destroyed" /var/log/mediamtx.log

# Cek HLS lokal (wajib -L)
curl -sL -m 15 http://127.0.0.1:8888/cam1_uji_sd/index.m3u8 | head -6

# Cek HLS lewat URL tunnel aktif (wajib -L)
TUNNEL="$(cat /opt/mediamtx/tunnel-url.txt)"
curl -sL -m 15 "$TUNNEL/cam1_uji_sd/index.m3u8" | head -6

# Validasi + backup + restart MediaMTX dengan aman
/opt/mediamtx/mediamtx --validate-conf /tmp/calon.yml && \
  cp /opt/mediamtx/mediamtx.yml /opt/mediamtx/mediamtx.yml.bak-$(date +%F) && \
  cp /tmp/calon.yml /opt/mediamtx/mediamtx.yml && \
  systemctl restart mediamtx && \
  sleep 12 && \
  systemctl is-active mediamtx
```

---

## 7. Rencana Selanjutnya (Produksi 6–8 Kamera & Lepas Repo Lama)

1. **NVR 8ch + HDD** = pegang semua RTSP kamera (toleran timestamp acak) + rekam 24 jam.
2. **Kamera PoE kabel** (Hikvision / Dahua / Hilook 4MP) = dual-stream beneran. Jangan beli tipe `IPD-13AK2-3.6` lagi.
3. **STB tetap streamer** = tarik substream dari 1 IP NVR (bukan 8 koneksi langsung ke kamera), sebar HLS ke warga + HD on-demand admin.
4. **Domain `.my.id` + Named Tunnel** = hilangkan URL acak `trycloudflare.com` dari Quick Tunnel.
5. **Uji 5 orang bersamaan** = pakai unit contoh ini (SD, ekspektasi patah sesekali tertutup buffer). Fokus uji jaringan, bukan ketajaman gambar.
6. **Opsi cadangan bila kamera contoh ngadat saat demo:** ganti `hlsVariant: mpegts` (lebih sabar, delay +3–5 detik) ATAU pasang ffmpeg normalizer (`-fflags +genpts+igndts+discardcorrupt`) di depan MediaMTX. Untuk 1 kamera enteng; untuk 8 kamera serahkan ke NVR.
7. **Migrasi DB kamera & laporan ke Neon PostgreSQL (`karturt`):** pindahkan CRUD daftar kamera CCTV dan laporan warga dari Cloudflare D1 (`cctv-perumnas2.pages.dev`) langsung ke database `karturt`, agar `/api/cctv/*` tidak lagi bergantung pada proxy upstream dan deployment Cloudflare Pages + D1 lama bisa dipensiunkan sepenuhnya.
