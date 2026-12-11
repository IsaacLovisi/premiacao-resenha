"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

const EVERY_MS = 30_000;

// Keeps open pages fresh without hammering the server: every 30 s (only while the tab is on screen,
// and right away when the person comes back to it) it asks for the data version, and re-renders the
// page only if something changed. Client state (current category, text being typed) is kept.
export default function LiveUpdates() {
  const router = useRouter();
  const pathname = usePathname();
  const seen = useRef<string | null>(null);

  useEffect(() => {
    // The TV ceremony plays a frozen result; nothing there should change under it.
    if (pathname.startsWith("/admin/cerimonia") || pathname.startsWith("/dev")) return;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const r = await fetch("/api/versao", { cache: "no-store" });
        const { v, phase } = await r.json();
        const key = `${v}|${phase}`;
        if (seen.current !== null && seen.current !== key) router.refresh();
        seen.current = key;
      } catch {}
    };
    void check();
    const id = setInterval(check, EVERY_MS);
    const onBack = () => document.visibilityState === "visible" && void check();
    document.addEventListener("visibilitychange", onBack);
    window.addEventListener("focus", onBack);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onBack);
      window.removeEventListener("focus", onBack);
    };
  }, [pathname, router]);

  return null;
}
