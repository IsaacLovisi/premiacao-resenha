"use client";

import { useState } from "react";
import type { Phase, Schedule } from "@/lib/data";
import Countdown from "../components/Countdown";
import { setSchedule } from "./actions";

const ROWS: { key: keyof Schedule; label: string; help: string; after: Phase[] }[] = [
  { key: "indicacoesAte", label: "Indicações fecham", help: "As histórias são montadas pra você revisar.", after: ["curadoria", "votacao", "encerrado", "revelado"] },
  { key: "votacaoAbre", label: "Votação abre", help: "Abre sozinha, mesmo se você ainda estiver revisando.", after: ["votacao", "encerrado", "revelado"] },
  { key: "votacaoAte", label: "Votação fecha", help: "O resultado fica guardado pra cerimônia.", after: ["encerrado", "revelado"] },
];

// <input type="datetime-local"> works in the organizer's own time zone; the server gets plain timestamps.
const toInput = (ms?: number) => {
  if (!ms) return "";
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
};

export default function ScheduleCard({ phase, schedule }: { phase: Phase; schedule: Schedule }) {
  const [values, setValues] = useState(() =>
    Object.fromEntries(ROWS.map((r) => [r.key, toInput(schedule[r.key])])) as Record<keyof Schedule, string>,
  );
  const ms = (v: string) => (v ? String(new Date(v).getTime()) : "");
  const order = ROWS.map((r) => (values[r.key] ? new Date(values[r.key]).getTime() : null));
  const outOfOrder = order.some((t, i) => t && order.slice(0, i).some((u) => u && u > t));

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
              <span className="row" style={{ gap: 6, flex: "1 1 220px" }}>
                <input
                  type="datetime-local"
                  value={values[r.key]}
                  disabled={passed}
                  onChange={(e) => setValues((v) => ({ ...v, [r.key]: e.target.value }))}
                  style={{ flex: 1, minWidth: 0 }}
                  aria-label={r.label}
                />
                {values[r.key] && !passed && (
                  <button type="button" className="btn text sm" onClick={() => setValues((v) => ({ ...v, [r.key]: "" }))}>
                    Tirar
                  </button>
                )}
              </span>
              <input type="hidden" name={r.key} value={passed ? "" : ms(values[r.key])} />
            </div>
          );
        })}
      </div>
      {outOfOrder && <div className="msg err" style={{ marginTop: 12 }}>Os horários estão fora de ordem.</div>}
      <div className="row" style={{ marginTop: 14 }}>
        <button className="btn" disabled={outOfOrder}>
          Salvar prazos
        </button>
      </div>
    </form>
  );
}
