"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

function left(ms: number) {
  const m = Math.max(0, Math.round(ms / 60000));
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  const min = m % 60;
  if (d) return `${d} ${d === 1 ? "dia" : "dias"}${h ? ` e ${h} h` : ""}`;
  if (h) return `${h} h${min ? ` ${min} min` : ""}`;
  return min <= 1 ? "menos de 1 min" : `${min} min`;
}

export const formatWhen = (at: number) =>
  new Date(at).toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** "Indicações fecham em 2 dias e 3 h (sex., 15/12, 23:59)". Refreshes the page when time is up. */
export default function Countdown({ at, label }: { at: number; label: string }) {
  const router = useRouter();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 20_000);
    const done = setTimeout(() => router.refresh(), Math.max(0, at - Date.now()) + 1500);
    return () => {
      clearInterval(id);
      clearTimeout(done);
    };
  }, [at, router]);
  if (now === null) return null; // rendered only on the client, in the viewer's own time zone
  return (
    <div className="countdown">
      <span className="dot" />
      <span>
        {label} {at > now ? <>em <strong>{left(at - now)}</strong></> : <strong>agora</strong>}{" "}
        <span className="muted">({formatWhen(at)})</span>
      </span>
    </div>
  );
}
