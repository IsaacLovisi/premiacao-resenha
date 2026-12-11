"use client";

import { useState } from "react";
import type { Phase, Schedule } from "@/lib/data";
import { longBr, maskDate, maskTime, parseBr, toBr } from "@/lib/brTime";
import Countdown from "../components/Countdown";
import { setSchedule } from "./actions";

const ROWS: { key: keyof Schedule; label: string; help: string; after: Phase[] }[] = [
  { key: "indicacoesAte", label: "Indicações fecham", help: "As histórias são montadas pra você revisar.", after: ["curadoria", "votacao", "encerrado", "revelado"] },
  { key: "votacaoAbre", label: "Votação abre", help: "Abre sozinha, mesmo se você ainda estiver revisando.", after: ["votacao", "encerrado", "revelado"] },
  { key: "votacaoAte", label: "Votação fecha", help: "O resultado fica guardado pra cerimônia.", after: ["encerrado", "revelado"] },
];

// Typed as dd/mm/aaaa + hh:mm in Brasília time (the native date picker follows the browser's language,
// which may be American). The server only ever gets plain timestamps.
type Field = { date: string; time: string };
const toField = (ms?: number): Field => (ms ? toBr(ms) : { date: "", time: "" });
const fieldMs = (f: Field) => parseBr(f.date, f.time);
const isEmpty = (f: Field) => !f.date && !f.time;

export default function ScheduleCard({ phase, schedule }: { phase: Phase; schedule: Schedule }) {
  const [values, setValues] = useState(
    () => Object.fromEntries(ROWS.map((r) => [r.key, toField(schedule[r.key])])) as Record<keyof Schedule, Field>,
  );
  const set = (key: keyof Schedule, patch: Partial<Field>) => setValues((v) => ({ ...v, [key]: { ...v[key], ...patch } }));
  const order = ROWS.map((r) => fieldMs(values[r.key]));
  const outOfOrder = order.some((t, i) => t && order.slice(0, i).some((u) => u && u > t));
  const invalid = ROWS.some((r) => !r.after.includes(phase) && !isEmpty(values[r.key]) && !fieldMs(values[r.key]));

  return (
    <form action={setSchedule} className="card">
      <h2>Prazos automáticos</h2>
      <p className="help" style={{ marginBottom: 14 }}>
        Na hora marcada o app muda de etapa sozinho e a galera vê a contagem regressiva. Você continua podendo
        avançar ou voltar quando quiser — ao mudar na mão, prazos que já passaram são descartados.
      </p>
      <div className="list">
        {ROWS.map((r) => {
          const passed = r.after.includes(phase);
          return (
            <div key={r.key} className="list-row" style={{ flexWrap: "wrap", alignItems: "flex-start" }}>
              <span className="grow" style={{ flex: "1 1 200px" }}>
                <strong>{r.label}</strong>
                <div className="muted small">{passed ? "Essa etapa já passou." : r.help}</div>
                {schedule[r.key] && !passed && <Countdown at={schedule[r.key]!} label="Faltam" />}
              </span>
              <span style={{ flex: "1 1 240px" }}>
                <span className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="dd/mm/aaaa"
                    value={values[r.key].date}
                    disabled={passed}
                    onChange={(e) => set(r.key, { date: maskDate(e.target.value) })}
                    style={{ flex: "1 1 120px", minWidth: 0 }}
                    aria-label={`${r.label}: data`}
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="hh:mm"
                    value={values[r.key].time}
                    disabled={passed}
                    onChange={(e) => set(r.key, { time: maskTime(e.target.value) })}
                    style={{ flex: "0 0 84px" }}
                    aria-label={`${r.label}: hora`}
                  />
                  {!isEmpty(values[r.key]) && !passed && (
                    <button type="button" className="btn text sm" onClick={() => set(r.key, { date: "", time: "" })}>
                      Tirar
                    </button>
                  )}
                </span>
                {!passed && !isEmpty(values[r.key]) && (
                  <span className="small" style={{ display: "block", marginTop: 4, color: fieldMs(values[r.key]) ? "var(--body)" : "var(--danger)" }}>
                    {fieldMs(values[r.key]) ? `${longBr(fieldMs(values[r.key])!)} (horário de Brasília)` : "Data ou hora inválida (use dd/mm/aaaa e hh:mm)"}
                  </span>
                )}
              </span>
              <input type="hidden" name={r.key} value={passed ? "" : String(fieldMs(values[r.key]) ?? "")} />
            </div>
          );
        })}
      </div>
      {outOfOrder && <div className="msg err" style={{ marginTop: 12 }}>Os horários estão fora de ordem.</div>}
      <div className="row" style={{ marginTop: 14 }}>
        <button className="btn" disabled={outOfOrder || invalid}>
          Salvar prazos
        </button>
      </div>
    </form>
  );
}
