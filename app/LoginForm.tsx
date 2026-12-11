"use client";

import { useActionState } from "react";
import { login } from "./actions";

export default function LoginForm() {
  const [msg, action, pending] = useActionState(login, null);
  return (
    <form action={action} className="stack">
      <label className="field-title" htmlFor="code">
        Seu código
      </label>
      <input
        id="code"
        type="text"
        name="code"
        placeholder="Ex.: K7MX2P"
        autoCapitalize="characters"
        autoComplete="off"
        required
        style={{ letterSpacing: "0.15em", fontSize: "1.15rem" }}
      />
      <button className="btn lg block" disabled={pending}>
        {pending ? "Entrando…" : "Entrar"}
      </button>
      {msg?.error && <div className="msg err">{msg.error}</div>}
    </form>
  );
}
