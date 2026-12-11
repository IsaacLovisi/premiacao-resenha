"use client";

import { useActionState, useState } from "react";
import { login, loginPin } from "./actions";

export default function LoginForm() {
  const [withCode, setWithCode] = useState(false);
  const [pinMsg, pinAction, pinPending] = useActionState(loginPin, null);
  const [codeMsg, codeAction, codePending] = useActionState(login, null);

  if (withCode)
    return (
      <form action={codeAction} className="stack">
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
        <button className="btn lg block" disabled={codePending}>
          {codePending ? "Entrando…" : "Entrar"}
        </button>
        {codeMsg?.error && <div className="msg err">{codeMsg.error}</div>}
        <button type="button" className="btn text sm" onClick={() => setWithCode(false)}>
          Entrar com nome e CPF
        </button>
      </form>
    );

  return (
    <form action={pinAction} className="stack">
      <label className="field-title" htmlFor="name">
        Seu nome
      </label>
      <input id="name" type="text" name="name" placeholder="Como está na premiação" autoComplete="nickname" required />
      <label className="field-title" htmlFor="pin">
        4 primeiros números do CPF
      </label>
      <input
        id="pin"
        name="pin"
        type="password"
        inputMode="numeric"
        pattern="[0-9]{4}"
        maxLength={4}
        minLength={4}
        required
        autoComplete="off"
        style={{ letterSpacing: "0.5em", fontSize: "1.3rem" }}
      />
      <button className="btn lg block" disabled={pinPending}>
        {pinPending ? "Entrando…" : "Entrar"}
      </button>
      {pinMsg?.error && <div className="msg err">{pinMsg.error}</div>}
      <button type="button" className="btn text sm" onClick={() => setWithCode(true)}>
        Primeira vez? Entrar com o código do link
      </button>
    </form>
  );
}
