import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import vm from "node:vm";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";
import { InstallApp } from "@/components/install-app";

describe("online-only installable PWA", () => {
  it("has a stable public launch URL without account information and standard standalone metadata", () => {
    expect(manifest()).toMatchObject({ id: "/", start_url: "/", scope: "/", name: "Portal RT.05", short_name: "RT.05",
      lang: "id-ID", display: "standalone", prefer_related_applications: false });
    expect(manifest().icons?.map((icon) => icon.sizes)).toContain("192x192");
    expect(manifest().icons?.map((icon) => icon.sizes)).toContain("512x512");
  });

  it("serves actual PNG artwork at the declared dimensions, including Apple and maskable icons", () => {
    for (const icon of [...manifest().icons!, { src: "/pwa/rt05-apple-touch-icon.png", sizes: "180x180", type: "image/png" }]) {
      expect(icon.src).toMatch(/^\/pwa\/[a-z0-9-]+\.png$/);
      const png = readFileSync(join(process.cwd(), "public", icon.src));
      expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
      expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(icon.sizes);
    }
    expect(manifest().icons?.find((icon) => icon.purpose === "maskable")).toBeDefined();
  });

  it("uses RT05 artwork for every installation icon", () => {
    expect(manifest().icons?.every((icon) => icon.src.startsWith("/pwa/rt05-"))).toBe(true);
    const svg = readFileSync(join(process.cwd(), "public/pwa/rt05.svg"), "utf8");
    expect(svg).toContain("<title>RT05</title>");
    expect(svg).toContain(">RT</text>");
    expect(svg).toContain(">05</text>");
  });

  it("provides an accessible browser fallback without falsely showing a native installation action", () => {
    const html = renderToStaticMarkup(createElement(InstallApp));
    expect(html).toContain("Pasang di HP");
    expect(html).toContain("Android:");
    expect(html).toContain("iPhone/iPad:");
    expect(html).toContain("Sambungan internet tetap diperlukan");
    expect(html).not.toContain(">Pasang KartuRT</button>");
  });

  it("limits the service worker strictly to opt-in Web Push without fetch interception or offline caching", () => {
    function files(folder: string): string[] {
      return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => entry.isDirectory()
        ? files(join(folder, entry.name)) : /\.[tj]sx?$/.test(entry.name) ? [join(folder, entry.name)] : []);
    }
    const pushBellRelPath = "src/components/portal-push-bell.tsx";
    for (const path of files(join(process.cwd(), "src"))) {
      const content = readFileSync(path, "utf8");
      const rel = relative(process.cwd(), path).replaceAll("\\", "/");
      expect(content, rel).not.toMatch(/caches\s*\.\s*open\s*\(|from\s*["']workbox/);
      if (rel === pushBellRelPath) {
        const permIdx = content.indexOf("Notification.requestPermission()");
        const regIdx = content.indexOf('navigator.serviceWorker.register("/sw.js"');
        expect(permIdx, rel).toBeGreaterThan(-1);
        expect(regIdx, rel).toBeGreaterThan(permIdx);
        expect(content, rel).toMatch(/navigator\.serviceWorker\.register\(\s*["']\/sw\.js["']\s*,\s*\{\s*scope:\s*["']\/["']/);
        const allRegs = content.match(/serviceWorker\s*\.\s*register\s*\(/g) ?? [];
        expect(allRegs, rel).toHaveLength(1);
      } else {
        expect(content, rel).not.toMatch(/serviceWorker\s*\.\s*register\s*\(/);
      }
    }

    const swCode = readFileSync(join(process.cwd(), "public/sw.js"), "utf8");
    const listeners = new Map<string, Array<(...args: unknown[]) => unknown>>();
    let cachesTouched = false;
    const mockCaches = new Proxy({}, {
      get() {
        cachesTouched = true;
        throw new Error("Push-only service worker must not access CacheStorage.");
      },
    });
    const mockSelf = {
      location: { origin: "https://portal.example.test" },
      skipWaiting() {},
      clients: {
        claim: async () => {},
        matchAll: async () => [],
        openWindow: async () => undefined,
      },
      registration: {
        showNotification: async () => {},
      },
      addEventListener(type: string, handler: (...args: unknown[]) => unknown) {
        const list = listeners.get(type) ?? [];
        list.push(handler);
        listeners.set(type, list);
      },
    };
    const sandbox = {
      self: mockSelf,
      caches: mockCaches,
      URL,
      console,
    };
    vm.runInNewContext(swCode, sandbox, { filename: "public/sw.js" });

    expect(Array.from(listeners.keys()).sort()).toEqual([
      "activate",
      "install",
      "notificationclick",
      "push",
    ]);
    expect(listeners.has("fetch")).toBe(false);
    expect(cachesTouched).toBe(false);
    expect(swCode).not.toMatch(/\bcaches\b|workbox|fetch\s*\(/);
  });
});
