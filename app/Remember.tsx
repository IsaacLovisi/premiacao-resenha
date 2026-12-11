"use client";

import { useEffect, useState } from "react";

// Backup of the login in the browser's own storage: if the cookie ever goes missing (cleared by the
// phone, or the site opened in a different browser tab/app that still shares storage), the person
// is logged straight back in instead of being asked for their code again.
const KEY = "awards-code";

const read = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};
const write = (code: string | null) => {
  try {
    if (code) localStorage.setItem(KEY, code);
    else localStorage.removeItem(KEY);
  } catch {}
};

/** On the hub: remember who is logged in. */
export function RememberMe({ code }: { code: string }) {
  useEffect(() => write(code), [code]);
  return null;
}

/** On the login page: log back in with the saved code, unless it was just rejected. */
export function AutoLogin({ rejected }: { rejected: boolean }) {
  const [trying, setTrying] = useState(false);
  useEffect(() => {
    if (rejected) return write(null);
    const code = read();
    if (code) {
      setTrying(true);
      window.location.replace(`/entrar/${encodeURIComponent(code)}`);
    }
  }, [rejected]);
  if (!trying) return null;
  return (
    <div className="crop-overlay" style={{ background: "var(--bg)" }}>
      <p className="help" style={{ fontSize: "1.05rem" }}>
        Entrando…
      </p>
    </div>
  );
}

/** "Sair" also forgets the saved code, so logging out really logs out. */
export function LogoutButton({
  action,
  label = "Sair",
  className = "btn text sm",
}: {
  action: () => Promise<void>;
  label?: string;
  className?: string;
}) {
  return (
    <form action={action} onSubmit={() => write(null)}>
      <button className={className}>{label}</button>
    </form>
  );
}
