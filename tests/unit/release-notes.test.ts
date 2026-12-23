import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import packageJson from "../../package.json";
import { APP_RELEASE_DATE, APP_VERSION, RELEASE_NOTES } from "@/lib/release-notes";
import { VersionBadge } from "@/components/version-badge";

describe("app version control and release notes", () => {
  it("keeps APP_VERSION aligned with package.json and includes valid release dates", () => {
    expect(APP_VERSION).toBe(packageJson.version);
    expect(APP_RELEASE_DATE).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(RELEASE_NOTES.length).toBeGreaterThanOrEqual(3);
    expect(RELEASE_NOTES[0]?.version).toBe(APP_VERSION);
    expect(RELEASE_NOTES[0]?.date).toBe(APP_RELEASE_DATE);
    for (const release of RELEASE_NOTES) {
      expect(release.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(release.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(release.items.length).toBeGreaterThan(0);
    }
  });

  it("renders a compact accessible version trigger button in the header", () => {
    const markup = renderToStaticMarkup(createElement(VersionBadge));
    expect(markup).toContain(`v${APP_VERSION}`);
    expect(markup).toContain('aria-haspopup="dialog"');
    expect(markup).toContain("Buka catatan pembaruan");
  });
});
