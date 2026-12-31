# PWA dasar KartuRT

PWA dasar menambahkan identitas aplikasi dan pemasangan ke layar utama. Manifest memiliki ID dan start URL `/`, sehingga peluncuran membuka pilihan Warga/Pengurus tanpa menyimpan akun atau mengunci jenis peran. Browser yang mendukung pemasangan memakai tampilan `standalone`.

Ikon PNG 192/512 px dan Apple 180 px memakai inisial **RT05** dalam dua baris, dengan warna KartuRT. Sumber vektornya adalah `public/pwa/rt05.svg`. Nama berkas RT05 yang baru membedakan ikon ini dari ikon K pada prototipe sebelumnya. Ikon maskable 512 px menyediakan ruang aman tambahan untuk pemotongan ikon oleh sistem operasi. Metadata Apple dan warna tema dipasang pada layout bersama.

## Penggunaan

Buka **Pasang di HP** di footer. Bila browser mengirim event pemasangan, tombol **Pasang KartuRT** membuka dialog bawaan browser. Jika event tidak tersedia, panduan Android dan iPhone tetap dapat dibaca. Pembatalan atau penolakan browser tidak dianggap sebagai pemasangan berhasil. Panduan disembunyikan ketika aplikasi berjalan dalam mode standalone atau browser mengonfirmasi pemasangan.

- Android: menu browser → Pasang aplikasi / Tambahkan ke layar utama.
- iPhone/iPad: Safari → Bagikan → Tambahkan ke Layar Utama.
- Akses dan perilaku pemasangan bergantung browser/perangkat; lihat [persyaratan dan dukungan pemasangan MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable).

## Batas data dan penerimaan

Aplikasi tetap membutuhkan internet. Mulai v2, terdapat service worker **khusus notifikasi** (`public/sw.js`, cakupan `/`) yang didaftarkan hanya setelah pengguna menekan tombol aktivasi notifikasi dan menyetujui izin browser lewat komponen lonceng (`src/components/portal-push-bell.tsx`). Service worker ini hanya menangani event `install`, `activate`, `push`, dan `notificationclick`. **Tidak ada** handler `fetch`, pre-cache, `CacheStorage`, offline fallback ke data lama, atau penyimpanan tambahan untuk laporan, akun, PIN, sesi, maupun transaksi di service worker. Pemasangan tidak mengubah otorisasi, login, logout, atau pencatatan pembayaran.

Pengujian lokal/otomatis tidak menggantikan konfirmasi pemasangan nyata pada Android dan iPhone milik pengguna. Jangan mencatat pemasangan perangkat fisik sebagai lulus berdasarkan emulasi browser saja. Pemasangan dan peluncuran ulang, izin dan penerimaan notifikasi saat aplikasi tertutup, login/logout, serta unduhan CSV dari aplikasi terpasang perlu dikonfirmasi pada perangkat nyata setelah rilis yang diizinkan.

Pemeriksaan lokal pada server Next.js sebelumnya memverifikasi manifest, ikon PNG, metadata Apple, dan ketiadaan error instalasi Chromium. Pada v2, kontrak service worker khusus push diverifikasi lewat tes unit sandbox (`tests/unit/pwa-manifest.test.ts`) yang memastikan tidak ada intersepsi `fetch` atau akses `CacheStorage`. Ini bukti lokal, bukan pemasangan atau pengiriman push pada perangkat fisik.
