import Link from "next/link";
import { redirect } from "next/navigation";
import { currentParticipant } from "@/lib/auth";
import { IconTrophy } from "./components/Icons";
import LoginForm from "./LoginForm";
import { AutoLogin } from "./Remember";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ codigo?: string }> }) {
  if (await currentParticipant()) redirect("/votar");
  const rejected = (await searchParams).codigo === "invalido";
  return (
    <main className="container" style={{ paddingTop: "12vh" }}>
      <AutoLogin rejected={rejected} />
      {rejected && (
        <div className="msg err" style={{ marginBottom: 20 }}>
          Esse código não vale mais. Pede o link de novo pro organizador.
        </div>
      )}
      <span className="medal" style={{ width: 56, height: 56 }}>
        <IconTrophy size={28} />
      </span>
      <h1 style={{ fontSize: "2.2rem", marginTop: 20 }}>Premiação da Resenha</h1>
      <p className="help" style={{ fontSize: "1.05rem", marginTop: 10 }}>
        Na primeira vez, entra pelo link que o organizador te mandou no privado. Depois, é só usar seu nome e os 4
        primeiros números do seu CPF.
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
