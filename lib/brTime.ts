// Dates are always shown and typed in Brasília time (UTC−3, no daylight saving since 2019),
// whatever the device's language or time zone.
export const BR_TZ = "America/Sao_Paulo";
const OFFSET = "-03:00";

/** "15/12/2026" + "23:59" (Brasília) → ms since epoch, or null if it isn't a valid date/time. */
export function parseBr(date: string, time: string): number | null {
  const d = date.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const t = time.match(/^(\d{2}):(\d{2})$/);
  if (!d || !t) return null;
  const [, dd, mm, yyyy] = d;
  const [, hh, mi] = t;
  if (+mm < 1 || +mm > 12 || +dd < 1 || +dd > 31 || +hh > 23 || +mi > 59) return null;
  const ms = new Date(`${yyyy}-${mm}-${dd}T${hh}:${mi}:00${OFFSET}`).getTime();
  // Reject impossible days like 31/02 (Date would roll them over).
  return Number.isFinite(ms) && toBr(ms).date === date ? ms : null;
}

/** ms → { date: "15/12/2026", time: "23:59" } in Brasília time. */
export function toBr(ms: number) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("pt-BR", {
      timeZone: BR_TZ,
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(ms))
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.day}/${parts.month}/${parts.year}`, time: `${parts.hour}:${parts.minute}` };
}

/** "sexta-feira, 15 de dezembro às 23:59" */
export function longBr(ms: number) {
  const day = new Date(ms).toLocaleDateString("pt-BR", { timeZone: BR_TZ, weekday: "long", day: "numeric", month: "long" });
  return `${day} às ${toBr(ms).time}`;
}

/** "sexta, 15/12 às 23:59" */
export function shortBr(ms: number) {
  const wd = new Date(ms).toLocaleDateString("pt-BR", { timeZone: BR_TZ, weekday: "long" }).split("-")[0];
  const { date, time } = toBr(ms);
  return `${wd}, ${date.slice(0, 5)} às ${time}`;
}

/** Typing helpers: keep only digits and insert the separators as you go. */
export const maskDate = (v: string) => {
  const n = v.replace(/\D/g, "").slice(0, 8);
  return [n.slice(0, 2), n.slice(2, 4), n.slice(4, 8)].filter(Boolean).join("/");
};
export const maskTime = (v: string) => {
  const n = v.replace(/\D/g, "").slice(0, 4);
  return n.length > 2 ? `${n.slice(0, 2)}:${n.slice(2)}` : n;
};
