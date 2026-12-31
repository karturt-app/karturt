"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { History, X } from "lucide-react";
import {
  APP_RELEASE_DATE,
  APP_RELEASE_DATE_LABEL,
  APP_VERSION,
  RELEASE_NOTES,
  type ReleaseChangeTag,
} from "@/lib/release-notes";

function tagClassName(tag: ReleaseChangeTag) {
  if (tag === "Baru") return "version-tag version-tag--new";
  if (tag === "Keamanan") return "version-tag version-tag--security";
  return "version-tag version-tag--fix";
}

export function VersionBadge() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeButtonRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function closeModal() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="version-pill"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Versi aplikasi v${APP_VERSION}, direvisi ${APP_RELEASE_DATE_LABEL}. Buka catatan pembaruan.`}
        title={`Versi v${APP_VERSION} (${APP_RELEASE_DATE_LABEL}) · Klik untuk melihat catatan pembaruan`}
      >
        <History size={12} aria-hidden="true" />
        <span>v{APP_VERSION}</span>
      </button>

      {open && typeof document !== "undefined"
        ? createPortal(
            <div
              className="version-modal-backdrop"
              role="presentation"
              onClick={(event) => {
                if (event.target === event.currentTarget) closeModal();
              }}
            >
              <section
                className="version-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="version-modal-title"
              >
                <header className="version-modal-header">
                  <div>
                    <p className="eyebrow">RIWAYAT VERSI</p>
                    <h2 id="version-modal-title">Catatan pembaruan Portal RT.05</h2>
                    <p className="version-modal-meta">
                      Versi aktif <strong>v{APP_VERSION}</strong> · Revisi{" "}
                      <time dateTime={APP_RELEASE_DATE}>{APP_RELEASE_DATE_LABEL}</time>
                    </p>
                  </div>
                  <button
                    ref={closeButtonRef}
                    type="button"
                    className="version-modal-close"
                    onClick={closeModal}
                    aria-label="Tutup catatan pembaruan"
                  >
                    <X size={18} aria-hidden="true" />
                  </button>
                </header>

                <div className="version-modal-body">
                  {RELEASE_NOTES.map((release, index) => (
                    <article
                      key={release.version}
                      className={`version-entry${index === 0 ? " is-current" : ""}`}
                    >
                      <div className="version-entry-head">
                        <div className="version-entry-badges">
                          <span className="version-entry-number">v{release.version}</span>
                          {index === 0 && <span className="version-entry-latest">Terbaru</span>}
                        </div>
                        <time dateTime={release.date}>{release.dateLabel}</time>
                      </div>
                      <h3>{release.title}</h3>
                      <ul className="version-entry-list">
                        {release.items.map((item) => (
                          <li key={item.text}>
                            <span className={tagClassName(item.tag)}>{item.tag}</span>
                            <span>{item.text}</span>
                          </li>
                        ))}
                      </ul>
                    </article>
                  ))}
                </div>

                <footer className="version-modal-footer">
                  <button type="button" className="button button--secondary" onClick={closeModal}>
                    Tutup
                  </button>
                </footer>
              </section>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
