import { Megaphone } from "lucide-react";

interface PortalRunningTextProps {
  text: string | null | undefined;
  enabled?: boolean;
}

export function PortalRunningText({ text, enabled = true }: PortalRunningTextProps) {
  const cleaned = text?.trim() ?? "";
  if (!enabled || !cleaned) return null;

  return (
    <div className="portal-ticker" role="region" aria-label="Pengumuman berjalan RT.05">
      <span className="portal-ticker-tag" aria-hidden="true">
        <Megaphone size={13} />
        <span>Info</span>
      </span>
      <div className="portal-ticker-viewport">
        <div className="portal-ticker-track">
          <span className="portal-ticker-item">{cleaned}</span>
          <span className="portal-ticker-sep" aria-hidden="true">•</span>
          <span className="portal-ticker-item" aria-hidden="true">{cleaned}</span>
          <span className="portal-ticker-sep" aria-hidden="true">•</span>
        </div>
      </div>
    </div>
  );
}
