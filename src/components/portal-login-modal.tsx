"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Lock, X } from "lucide-react";
import { UnifiedLoginForm } from "@/components/unified-login-form";

const OPEN_LOGIN_EVENT = "portal:open-login-modal";

export function PortalLoginModalHost() {
  const [open, setOpen] = useState(false);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    function handleOpen() {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      setOpen(true);
    }
    window.addEventListener(OPEN_LOGIN_EVENT, handleOpen);
    return () => window.removeEventListener(OPEN_LOGIN_EVENT, handleOpen);
  }, []);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const timer = window.setTimeout(() => {
      document.getElementById("portal-login-identifier")?.focus();
    }, 30);

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        previousFocusRef.current?.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function closeModal() {
    setOpen(false);
    previousFocusRef.current?.focus();
  }

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="portal-login-modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) closeModal();
      }}
    >
      <section
        className="portal-login-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="portal-login-modal-title"
      >
        <header className="portal-login-modal-head">
          <div>
            <span className="step-label">Masuk Portal RT.05</span>
            <h2 id="portal-login-modal-title">Warga &amp; Pengurus</h2>
          </div>
          <button
            type="button"
            className="portal-modal-close"
            onClick={closeModal}
            aria-label="Tutup jendela masuk"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="portal-login-modal-body">
          <UnifiedLoginForm />
        </div>
      </section>
    </div>,
    document.body,
  );
}

export function PortalLoginTrigger({
  variant = "primary",
  label = "Masuk Warga & Pengurus",
}: {
  variant?: "primary" | "inline";
  label?: string;
}) {
  function openModal() {
    window.dispatchEvent(new CustomEvent(OPEN_LOGIN_EVENT));
  }

  if (variant === "inline") {
    return (
      <button type="button" className="portal-inline-link portal-inline-trigger" onClick={openModal}>
        {label}
      </button>
    );
  }

  return (
    <button type="button" className="button button--primary portal-hero-login-btn" onClick={openModal}>
      <Lock size={16} aria-hidden="true" />
      <span>{label}</span>
      <ArrowRight size={16} aria-hidden="true" />
    </button>
  );
}
