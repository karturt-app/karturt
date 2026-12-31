import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Portal RT.05",
    short_name: "RT.05",
    description: "Portal warga RT.05: kartu iuran, CCTV, pengumuman, kontak penting, dan layanan lingkungan.",
    lang: "id-ID",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f3f6f4",
    theme_color: "#173745",
    prefer_related_applications: false,
    icons: [
      { src: "/pwa/rt05-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa/rt05-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa/rt05-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
