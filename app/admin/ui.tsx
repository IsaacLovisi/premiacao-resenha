"use client";

import { useActionState, useState } from "react";
import { adminLogin } from "./actions";

export function AdminLogin() {
  const [error, action, pending] = useActionState(adminLogin, null);
  return (
    <form action={action} className="stack" style={{ maxWidth: 420 }}>
      <input type="password" name="password" placeholder="Senha" required autoFocus />
      <button className="btn lg block" disabled={pending}>
        Entrar
      </button>
      {error && <div className="msg err">{error}</div>}
    </form>
  );
}

export function CopyButton({ text, label = "Copiar" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn secondary sm"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? "Copiado ✓" : label}
    </button>
  );
}

// Submit button that asks for confirmation first.
export function ConfirmButton({
  children,
  message,
  className = "btn",
}: {
  children: React.ReactNode;
  message: string;
  className?: string;
}) {
  return (
    <button
      className={className}
      onClick={(e) => {
        if (!confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}

// Upload a short audio file to replace one of the ceremony's synthesized sounds.
export function SoundUpload({
  name,
  url,
  upload,
}: {
  name: string;
  url?: string;
  upload: (name: string, dataUrl: string) => Promise<string | null>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="row" style={{ gap: 6 }}>
      {url && (
        <button type="button" className="btn secondary sm" onClick={() => new Audio(url).play()}>
          Ouvir
        </button>
      )}
      <label className="btn secondary sm" style={{ cursor: "pointer" }}>
        {busy ? "Enviando…" : url ? "Trocar arquivo" : "Enviar arquivo"}
        <input
          type="file"
          accept="audio/*,.ogg,.mp3,.wav"
          hidden
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setBusy(true);
            setError(null);
            const reader = new FileReader();
            reader.onload = async () => {
              // Some browsers report .ogg without a type; give it one so the server accepts it.
              let data = String(reader.result);
              if (data.startsWith("data:application/octet-stream") || data.startsWith("data:;"))
                data = data.replace(/^data:[^;]*;/, "data:audio/ogg;");
              setError(await upload(name, data));
              setBusy(false);
            };
            reader.readAsDataURL(file);
          }}
        />
      </label>
      {error && <span className="small" style={{ color: "var(--danger)" }}>{error}</span>}
    </span>
  );
}
