"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, RefreshCw } from "lucide-react";

interface PortalRetryButtonProps {
  label?: string;
  className?: string;
}

export function PortalRetryButton({
  label = "Coba lagi",
  className = "button button--secondary portal-retry-btn",
}: PortalRetryButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleRetry() {
    if (isPending) return;
    startTransition(() => {
      router.refresh();
    });
  }

  return (
    <button
      type="button"
      className={className}
      disabled={isPending}
      aria-busy={isPending}
      onClick={handleRetry}
    >
      <RefreshCw
        size={15}
        className={isPending ? "spinner" : undefined}
        aria-hidden="true"
      />
      <span>{isPending ? "Memuat..." : label}</span>
    </button>
  );
}

interface PortalRetryCardProps {
  title: string;
  description?: string;
  showRetry?: boolean;
  retryLabel?: string;
  role?: "alert" | "status";
}

export function PortalRetryCard({
  title,
  description = "Koneksi ke server sedang terganggu. Data asli tidak hilang.",
  showRetry = true,
  retryLabel = "Coba lagi",
  role = "alert",
}: PortalRetryCardProps) {
  return (
    <div className="portal-empty-card portal-error-card" role={role} aria-live="polite">
      <AlertTriangle size={22} className="portal-error-card-icon" aria-hidden="true" />
      <div className="portal-error-card-copy">
        <strong>{title}</strong>
        <p>{description}</p>
      </div>
      {showRetry && <PortalRetryButton label={retryLabel} />}
    </div>
  );
}
