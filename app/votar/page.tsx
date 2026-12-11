import Link from "next/link";
import { redirect } from "next/navigation";
import { currentParticipant } from "@/lib/auth";
import {
  type Phase,
  getAllNominations,
  getAllVotes,
  getCategories,
  getFinalists,
  getPeopleRefs,
  getSettings,
  toRef,
} from "@/lib/data";
import { logout } from "../actions";
import { IconArrowRight, IconCheck, IconTrophy } from "../components/Icons";
import { Avatar, AvatarStack } from "../components/People";
import PinSetup from "./PinSetup";
import ProfileCard from "./ProfileCard";
import Countdown from "../components/Countdown";
import { LogoutButton, RememberMe } from "../Remember";

export const dynamic = "force-dynamic";

const STEP_OF: Record<Phase, number> = { indicacoes: 0, curadoria: 1, votacao: 1, encerrado: 2, revelado: 2 };

export default async function Hub() {
  const me = await currentParticipant();
  if (!me) redirect("/");
  if (!me.pin) return <PinSetup firstName={me.name.split(/\s+/)[0]} fullName={me.name} />;
  const [{ phase, schedule = {} }, allCats, people, noms, votes, finalists] = await Promise.all([
    getSettings(),
    getCategories(),
    getPeopleRefs(),
    getAllNominations(),
    getAllVotes(),
    getFinalists(),
  ]);

  const nominating = phase === "indicacoes";
  const voting = phase === "votacao";
  const cats = voting ? allCats.filter((c) => finalists[c.id]?.length) : allCats;
  const mine: Record<string, unknown> = (nominating ? noms[me.id] : votes[me.id]) ?? {};
  const done = cats.filter((c) => mine[c.id]).length;
  const flowHref = nominating ? "/votar/indicar" : "/votar/votacao";
  // Who already took part (never what they chose): a small nudge for the rest.
  const source: Record<string, object> = nominating ? noms : votes;
  const active = people.filter((p) => Object.keys(source[p.id] ?? {}).length > 0);

  const step = STEP_OF[phase];
  const cta =
    done === 0
      ? nominating
        ? "Começar a indicar"
        : "Começar a votar"
      : done === cats.length
        ? nominating
          ? "Revisar minhas indicações"
          : "Revisar meus votos"
        : `Continuar (${done} de ${cats.length})`;

  const task: Record<Phase, { title: string; text: string }> = {
    indicacoes: {
      title: "Agora: indicar",
      text: "Em cada categoria, escolha uma história que alguém já contou ou escreva a sua. Leva uns 5 minutos e dá pra parar e continuar depois.",
    },
    curadoria: {
      title: "Indicações encerradas",
      text: "O organizador está revisando as histórias. Quando a votação abrir, é só voltar neste mesmo link.",
    },
    votacao: {
      title: "Agora: votar",
      text: "Em cada categoria, toque na história que merece ganhar. O voto é secreto.",
    },
    encerrado: {
      title: "Votação encerrada",
      text: "Os votos estão guardados. Ninguém sabe o resultado, nem o organizador. Os vencedores aparecem na cerimônia.",
    },
    revelado: { title: "Saiu o resultado!", text: "Os vencedores já foram revelados na cerimônia." },
  };

  return (
    <main className="container">
      <div className="page-head">
        <span className="brand">
          <span className="medal">
            <IconTrophy />
          </span>
          Premiação da Resenha
        </span>
        <LogoutButton action={logout} />
        <RememberMe code={me.code} />
      </div>

      <h1 style={{ marginTop: 12 }}>Oi, {me.name.split(/\s+/)[0]}!</h1>

      <div className="steps" aria-label="Etapas">
        {["Indicar", "Votar", "Cerimônia"].map((name, i) => (
          <div key={name} className={`step${i < step ? " done" : i === step ? " current" : ""}`}>
            <div className="bar" />
            <div className="name">
              {i + 1}. {name}
            </div>
          </div>
        ))}
      </div>

      <section className="task">
        <h1>{task[phase].title}</h1>
        <p>{task[phase].text}</p>
        {phase === "indicacoes" && schedule.indicacoesAte && <Countdown at={schedule.indicacoesAte} label="Indicações fecham" />}
        {phase === "curadoria" && schedule.votacaoAbre && <Countdown at={schedule.votacaoAbre} label="Votação abre" />}
        {phase === "votacao" && schedule.votacaoAte && <Countdown at={schedule.votacaoAte} label="Votação fecha" />}
        {(nominating || voting) && (
          <>
            <div className="row" style={{ justifyContent: "space-between", margin: "18px 0 8px" }}>
              <span className="small" style={{ fontWeight: 600 }}>
                Seu progresso
              </span>
              <span className="small muted">
                {done} de {cats.length} categorias
              </span>
            </div>
            <div className="progress">
              <div style={{ width: `${(done / Math.max(1, cats.length)) * 100}%` }} />
            </div>
            <Link className="btn lg block" href={flowHref} style={{ marginTop: 18 }}>
              {cta} <IconArrowRight size={20} />
            </Link>
          </>
        )}
        {phase === "revelado" && (
          <Link className="btn lg block" href="/resultados" style={{ marginTop: 18 }}>
            Ver os vencedores <IconArrowRight size={20} />
          </Link>
        )}
        {active.length > 0 && (nominating || voting) && (
          <div className="row" style={{ marginTop: 16, flexWrap: "nowrap" }}>
            <AvatarStack people={active.slice(0, 8)} size={26} />
            <span className="muted small">
              {active.length} de {people.length} amigos já {nominating ? "indicaram" : "votaram"}
            </span>
          </div>
        )}
      </section>

      <ProfileCard me={toRef(me)} />

      <details className="card people-card">
        <summary>
          <span>Quem está na premiação</span>
          <span className="row" style={{ gap: 8, flexWrap: "nowrap" }}>
            <AvatarStack people={people.slice(0, 5)} size={26} />
            <span className="muted small">{people.length}</span>
          </span>
        </summary>
        <div className="people-grid">
          {people.map((p) => (
            <div key={p.id} className="person">
              <Avatar person={p} size={56} />
              <span className="ellipsis">{p.id === me.id ? `${p.name} (você)` : p.name}</span>
            </div>
          ))}
        </div>
      </details>

      {(nominating || voting) && (
        <div className="section">
          <h2>Todas as categorias</h2>
          <p className="help" style={{ marginBottom: 12 }}>
            Toque numa categoria pra ir direto nela.
          </p>
          <div className="list">
            {cats.map((c, k) => (
              <Link key={c.id} href={`${flowHref}?c=${k}`} className="list-row">
                <span className="num">{k + 1}</span>
                <span className="grow">{c.name}</span>
                {mine[c.id] ? (
                  <span className="pill done">
                    <IconCheck size={14} /> Feito
                  </span>
                ) : (
                  <span className="pill">Falta</span>
                )}
              </Link>
            ))}
          </div>
        </div>
      )}
    </main>
  );
}
