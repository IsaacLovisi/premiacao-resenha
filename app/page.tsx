import Link from "next/link";
import { redirect } from "next/navigation";
import { currentParticipant } from "@/lib/auth";
import { IconTrophy } from "./components/Icons";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function Home() {
  if (await currentParticipant()) redirect("/votar");
  return (
    <main className="container" style={{ paddingTop: "12vh" }}>
      <span className="medal" style={{ width: 56, height: 56 }}>
        <IconTrophy size={28} />
      </span>
      <h1 style={{ fontSize: "2.2rem", marginTop: 20 }}>Premiação da Resenha</h1>
      <p className="help" style={{ fontSize: "1.05rem", marginTop: 10 }}>
        O jeito mais fácil de entrar é pelo link que o organizador te mandou no privado. Se preferir, digite seu código
        abaixo.
      </p>
      <div style={{ marginTop: 24 }}>
        <LoginForm />
      </div>
      <div className="row small muted" style={{ justifyContent: "space-between", marginTop: 48 }}>
        <Link href="/resultados">Ver resultados</Link>
        <Link href="/admin">Sou o organizador</Link>
      </div>
    </main>
  );
}
