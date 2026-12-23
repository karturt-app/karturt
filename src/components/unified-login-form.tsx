"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowRight, LoaderCircle, Lock } from "lucide-react";

export function UnifiedLoginForm() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [pin, setPin] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/login/unified", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          identifier: identifier.trim(),
          pin,
          website: honeypot,
        }),
      });
      const result = (await response.json().catch(() => ({}))) as {
        twoFactorRedirect?: boolean;
        message?: string;
      };

      if (!response.ok) {
        setError(
          response.status === 429
            ? "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi."
            : result.message ?? "Nomor rumah, username, atau PIN belum cocok.",
        );
        return;
      }

      if (result.twoFactorRedirect) {
        router.replace("/system/2fa");
        return;
      }
      router.replace("/app");
    } catch {
      setError("Koneksi belum berhasil. Cek jaringan lalu coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="login-form" onSubmit={handleSubmit} noValidate>
      <label className="field-label" htmlFor="portal-login-identifier">
        Nomor rumah atau username
      </label>
      <input
        className="form-input"
        id="portal-login-identifier"
        name="identifier"
        autoComplete="username"
        maxLength={100}
        placeholder="Contoh: BLOKC1 atau username"
        value={identifier}
        onChange={(event) => setIdentifier(event.target.value)}
        required
      />

      <label className="field-label" htmlFor="portal-login-pin">
        PIN 6 digit
      </label>
      <input
        className="form-input"
        id="portal-login-pin"
        name="pin"
        type="password"
        autoComplete="current-password"
        inputMode="numeric"
        maxLength={6}
        pattern="[0-9]{6}"
        placeholder="Masukkan 6 angka PIN"
        value={pin}
        onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 6))}
        required
      />

      <div className="honeypot" aria-hidden="true">
        <label htmlFor="portal-login-website">Website</label>
        <input
          id="portal-login-website"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          value={honeypot}
          onChange={(event) => setHoneypot(event.target.value)}
        />
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <button
        className="button button--primary login-submit"
        type="submit"
        disabled={busy || !identifier.trim() || pin.length !== 6}
      >
        {busy ? (
          <LoaderCircle className="spinner" size={18} aria-hidden="true" />
        ) : (
          <span>Masuk</span>
        )}
        {!busy && <ArrowRight size={18} aria-hidden="true" />}
      </button>

      <p className="entry-help">
        <Lock
          size={13}
          aria-hidden="true"
          style={{ display: "inline", verticalAlign: "-2px", marginRight: 5 }}
        />
        Otomatis menyesuaikan tampilan Warga, Bendahara, atau Ketua RT.
      </p>
      <p className="portal-unified-login-help">
        Lupa PIN? Hubungi pengurus RT, atau{" "}
        <Link href="/login/pengurus">pulihkan PIN pengurus</Link>.
      </p>
    </form>
  );
}
