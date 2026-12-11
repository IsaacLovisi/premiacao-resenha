"use client";

import { useActionState } from "react";
import { logout, savePin } from "../actions";
import { LogoutButton } from "../Remember";
import { IconTrophy } from "../components/Icons";

// First visit: link the first 4 CPF digits to the account, so name + digits work as a login later.
export default function PinSetup({ firstName, fullName }: { firstName: string; fullName: string }) {
  const [msg, action, pending] = useActionState(savePin, null);
  const digits = {
    type: "password",
    inputMode: "numeric" as const,
    pattern: "[0-9]{4}",
    maxLength: 4,
    minLength: 4,
    required: true,
    autoComplete: "off",
    style: { letterSpacing: "0.5em", fontSize: "1.4rem", textAlign: "center" as const },
  };
  return (
    <main className="container" style={{ paddingTop: "8vh" }}>
      <span className="medal" style={{ width: 56, height: 56 }}>
        <IconTrophy size={28} />
      </span>
      <h1 style={{ marginTop: 20 }}>Oi, {firstName}! Cria seu acesso</h1>
      <p className="help" style={{ fontSize: "1rem", marginTop: 8 }}>
        Digita os <strong>4 primeiros números do seu CPF</strong>. Se um dia o link sumir ou o celular esquecer, você
        entra com seu nome e esses 4 números. É só uma vez.
      </p>
      <form action={action} className="stack" style={{ marginTop: 24 }}>
        <label className="field-title" htmlFor="pin">
          4 primeiros números do CPF
        </label>
        <input id="pin" name="pin" {...digits} autoFocus />
        <label className="field-title" htmlFor="confirm">
          Repete pra confirmar
        </label>
        <input id="confirm" name="confirm" {...digits} />
        {msg?.error && <div className="msg err">{msg.error}</div>}
        <button className="btn lg block" disabled={pending}>
          {pending ? "Salvando…" : "Salvar e continuar"}
        </button>
      </form>
      <p className="muted small" style={{ marginTop: 16 }}>
        Os números não ficam guardados como texto: o app só guarda uma versão embaralhada pra conferir no login.
      </p>
      {/* Opened someone else's link by mistake: get out without creating anything on their account. */}
      <div className="card soft" style={{ marginTop: 28 }}>
        <strong>Não é {fullName}?</strong>
        <p className="help" style={{ margin: "4px 0 12px" }}>
          Esse link é de outra pessoa. Sai daqui e entra com o seu.
        </p>
        <LogoutButton action={logout} label="Sair e voltar pro login" className="btn secondary block" />
      </div>
    </main>
  );
}
