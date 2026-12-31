import { Megaphone } from "lucide-react";

interface PortalRunningTextProps {
  text: string | null | undefined;
  enabled?: boolean;
}

export function PortalRunningText({ text, enabled = true }: PortalRunningTextProps) {
  const cleaned = text?.trim() ?? "";
  if (!enabled || !cleaned) return null;

  const durationSec = Math.max(10, Math.min(45, Math.round(cleaned.length * 0.1)));

  return (
    <div className="portal-ticker" role="region" aria-label="Pengumuman berjalan RT.05">
      <span className="portal-ticker-tag" aria-hidden="true">
        <Megaphone size={13} />
        <span>Info</span>
      </span>
      <div className="portal-ticker-viewport">
        <div
          className="portal-ticker-track"
          style={{ animationDuration: `${durationSec}s` }}
        >
          <span className="portal-ticker-item">{cleaned}</span>
          <span className="portal-ticker-sep" aria-hidden="true">•</span>
          <span className="portal-ticker-item" aria-hidden="true">{cleaned}</span>
          <span className="portal-ticker-sep" aria-hidden="true">•</span>
        </div>
      </div>
    </div>
  );
}
