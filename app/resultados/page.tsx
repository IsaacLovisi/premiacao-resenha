import Link from "next/link";
import { getResults, getSettings } from "@/lib/data";
import { IconTrophy } from "../components/Icons";
import { AvatarStack, namesOf } from "../components/People";
import { MediaStrip } from "../components/Story";

export const dynamic = "force-dynamic";

export default async function Resultados() {
  const [{ phase }, results] = await Promise.all([getSettings(), getResults()]);

  if (phase !== "revelado" || !results) {
    return (
      <main className="container" style={{ paddingTop: "14vh" }}>
        <span className="medal" style={{ width: 56, height: 56 }}>
          <IconTrophy size={28} />
        </span>
        <h1 style={{ marginTop: 20 }}>Ainda é surpresa</h1>
        <p className="help" style={{ fontSize: "1.05rem" }}>
          Os vencedores aparecem na cerimônia. Depois o organizador libera os resultados aqui.
        </p>
        <Link className="btn secondary" href="/" style={{ marginTop: 20 }}>
          Voltar
        </Link>
      </main>
    );
  }

  return (
    <main className="container">
      <div className="page-head">
        <span className="brand">
          <span className="medal">
            <IconTrophy />
          </span>
          Premiação da Resenha
        </span>
      </div>
      <h1 style={{ marginTop: 12 }}>Vencedores</h1>
      {results.categories.map((r) => (
        <section key={r.category.id} className="card raised" style={{ marginTop: 20 }}>
          <span className="pill gold">{r.category.name}</span>
          {r.winners.length === 0 && <p className="muted" style={{ marginTop: 10 }}>Ninguém votou.</p>}
          {r.winners.map((w) => (
            <div key={w.id} style={{ marginTop: 14 }}>
              <div className="row" style={{ flexWrap: "nowrap" }}>
                <AvatarStack people={w.people} size={52} />
                <h2>{namesOf(w.people)}</h2>
              </div>
              {w.story && <p className="story-text">{w.story}</p>}
              <MediaStrip media={w.media} />
            </div>
          ))}
          <div style={{ marginTop: 16 }}>
            {r.ranking.map((x) => (
              <div key={x.id} className="bar-row">
                <span className="ellipsis">
                  {namesOf(x.people)}
                  {x.story && <span className="muted"> · {x.story}</span>}
                </span>
                <span className="muted">{x.votes} votos</span>
                <div className="track">
                  <div style={{ width: `${r.totalVotes ? (x.votes / r.totalVotes) * 100 : 0}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
