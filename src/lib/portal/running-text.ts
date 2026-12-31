import type { PortalAnnouncementDto } from "@/lib/portal/types";

type RunningTextAnnouncement = Pick<
  PortalAnnouncementDto,
  "title" | "body" | "eventDate" | "isPinned"
>;

const MAX_ANNOUNCEMENTS_IN_TICKER = 3;
const MAX_BODY_SNIPPET_LENGTH = 300;

function normalizeInline(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  const sliced = text.slice(0, maxLength - 1);
  const lastSpace = sliced.lastIndexOf(" ");
  const trimmed = (lastSpace > maxLength * 0.6 ? sliced.slice(0, lastSpace) : sliced).trimEnd();
  return `${trimmed}…`;
}

export function buildPortalRunningText(
  manualText: string | null | undefined,
  announcements: ReadonlyArray<RunningTextAnnouncement> = [],
): string | null {
  const parts: string[] = [];
  const seen = new Set<string>();

  const pushUnique = (raw: string) => {
    const cleaned = normalizeInline(raw);
    if (!cleaned) return;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    parts.push(cleaned);
  };

  const cleanedManual = normalizeInline(manualText);
  if (cleanedManual) {
    pushUnique(cleanedManual);
  }

  for (const item of announcements.slice(0, MAX_ANNOUNCEMENTS_IN_TICKER)) {
    const title = normalizeInline(item.title);
    const body = normalizeInline(item.body);

    if (!body && !title) continue;

    const entry = body ? truncateText(body, MAX_BODY_SNIPPET_LENGTH) : title;
    pushUnique(entry);
  }

  return parts.length > 0 ? parts.join("  •  ") : null;
}
