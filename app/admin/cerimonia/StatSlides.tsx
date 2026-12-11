"use client";

import type { PersonCount, PersonRef, SeasonStats } from "@/lib/data";
import { IconHeart } from "../../components/Icons";
import { AvatarStack, namesOf } from "../../components/People";

export interface StatSlide {
  id: string;
  flood?: boolean;
  confetti?: boolean;
  body: React.ReactNode;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const first = (p: PersonRef) => p.name.split(/\s+/)[0];

function Head({ kicker, title }: { kicker: string; title?: React.ReactNode }) {
  return (
    <>
      <span className="kicker">{kicker}</span>
      {title && <div className="big">{title}</div>}
    </>
  );
}

// 2nd · 1st · 3rd, with the winner raised in the middle.
function Podium({ items, unit }: { items: PersonCount[]; unit: [string, string] }) {
  const order = [items[1], items[0], items[2]].filter(Boolean);
  return (
    <div className="podium">
      {order.map((it) => {
        // Ties share the place: rank = 1 + how many have strictly more.
        const rank = 1 + items.filter((x) => x.count > it.count).length;
        return (
          <div key={it.person.id} className={`spot r${rank}`}>
            <span className="place">{rank}º</span>
            <AvatarStack people={[it.person]} size={rank === 1 ? 200 : 140} />
            <div className="who">{first(it.person)}</div>
            <div className="what">{plural(it.count, ...unit)}</div>
          </div>
        );
      })}
    </div>
  );
}

function Spotlight({ people, name, line }: { people: PersonRef[]; name?: string; line: React.ReactNode }) {
  return (
    <div style={{ animation: "fade-up 0.6s both" }}>
      <div style={{ margin: "4vh 0 2vh" }}>
        <AvatarStack people={people} size={220} />
      </div>
      <div className="tv-winner-name" style={{ fontSize: "clamp(3rem, 8vw, 8rem)" }}>
        {name ?? namesOf(people)}
      </div>
      <p className="tv-text" style={{ marginTop: "2vh" }}>
        {line}
      </p>
    </div>
  );
}

function SelfList({ label, items, unit }: { label: [string, string]; items: PersonCount[]; unit: [string, string] }) {
  return (
    <div>
      <div className="n">{items.length}</div>
      <div className="l">{items.length === 1 ? `pessoa ${label[0]}` : `pessoas ${label[1]}`}</div>
      <div className="self-list">
        {items.length === 0 && <span style={{ opacity: 0.6 }}>Ninguém. Humildade total.</span>}
        {items.map((it, i) => (
          <div key={it.person.id} className="self-row" style={{ animationDelay: `${0.4 + i * 0.12}s` }}>
            <AvatarStack people={[it.person]} size={52} />
            <span className="name">{first(it.person)}</span>
            <span className="times">{plural(it.count, ...unit)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function buildStatSlides(s: SeasonStats): StatSlide[] {
  const slides: (StatSlide | null | false)[] = [
    {
      id: "totals",
      body: (
        <>
          <Head kicker="Os números da temporada" title="A temporada em números" />
          <div className="tv-stats">
            {[
              [s.totals.stories, "histórias"],
              [s.totals.media, "fotos e vídeos"],
              [s.totals.votes, "votos"],
              [s.totals.categories, "categorias"],
              [s.totals.participants, "participantes"],
            ].map(([n, label]) => (
              <div key={label}>
                <div className="n">{n}</div>
                <div className="l">{label}</div>
              </div>
            ))}
          </div>
        </>
      ),
    },
    s.mostDisputed && {
      id: "disputed",
      body: (
        <>
          <Head kicker="Categoria mais disputada" title={s.mostDisputed.category} />
          <p className="tv-text" style={{ marginTop: "4vh" }}>
            {s.mostDisputed.stories} histórias brigando por um troféu só
          </p>
        </>
      ),
    },
    s.unanimity && {
      id: "unanimity",
      body: (
        <>
          <Head kicker="Unanimidade" title={`${Math.round(s.unanimity.pct * 100)}%`} />
          <div style={{ margin: "3vh 0" }}>
            <AvatarStack people={s.unanimity.people} size={120} />
          </div>
          <p className="tv-text">
            dos votos foram em <strong>{namesOf(s.unanimity.people)}</strong> em “{s.unanimity.category}”
          </p>
        </>
      ),
    },
    s.closest && {
      id: "closest",
      body: (
        <>
          <Head kicker="Disputa no voto a voto" title={s.closest.category} />
          <p className="tv-text" style={{ marginTop: "4vh" }}>
            {s.closest.margin === 0 ? (
              <>
                Deu empate entre <strong>{namesOf(s.closest.first)}</strong> e <strong>{namesOf(s.closest.second)}</strong>
              </>
            ) : (
              <>
                <strong>{namesOf(s.closest.first)}</strong> ganhou de <strong>{namesOf(s.closest.second)}</strong> por{" "}
                {plural(s.closest.margin, "votinho", "votos")}
              </>
            )}
          </p>
        </>
      ),
    },
    s.mostSupported && {
      id: "supported",
      body: (
        <>
          <Head kicker="A história mais apoiada" />
          <Spotlight
            people={s.mostSupported.people}
            line={
              <>
                “{s.mostSupported.story || "sem história, só o nome mesmo"}”
                <br />
                <span style={{ opacity: 0.7 }}>
                  {s.mostSupported.n} pessoas indicaram a mesma coisa em “{s.mostSupported.category}”
                </span>
              </>
            }
          />
        </>
      ),
    },
    s.longest && {
      id: "longest",
      body: (
        <>
          <Head kicker="Textão da temporada" />
          <div style={{ margin: "3vh 0" }}>
            <AvatarStack people={s.longest.people} size={100} />
          </div>
          <p className="tv-text" style={{ maxWidth: "70vw" }}>
            “{s.longest.story.slice(0, 220).trimEnd()}
            {s.longest.n > 220 ? (
              <>
                …” <strong>e continua por mais {s.longest.n - 220} caracteres</strong>
              </>
            ) : (
              "”"
            )}
          </p>
          <p className="kicker" style={{ marginTop: "3vh" }}>
            {s.longest.n} caracteres em “{s.longest.category}”
          </p>
        </>
      ),
    },
    s.mostCited.length > 0 && {
      id: "cited",
      body: (
        <>
          <Head kicker={s.mostCited.filter((t) => t.count === s.mostCited[0].count).length > 1 ? "Mais citado da temporada · empate!" : "Mais citado da temporada"} />
          <Podium items={s.mostCited} unit={["história", "histórias"]} />
        </>
      ),
    },
    s.duo && {
      id: "duo",
      body: (
        <>
          <Head kicker="Dupla inseparável" />
          <div className="duo">
            <AvatarStack people={[s.duo.people[0]]} size={200} />
            <IconHeart size={72} />
            <AvatarStack people={[s.duo.people[1]]} size={200} />
          </div>
          <div className="tv-winner-name" style={{ fontSize: "clamp(3rem, 7vw, 7rem)" }}>
            {namesOf(s.duo.people)}
          </div>
          <p className="tv-text" style={{ marginTop: "2vh" }}>
            juntos em {plural(s.duo.count, "história", "histórias")}
          </p>
        </>
      ),
    },
    s.ghosts.length > 0 && {
      id: "ghosts",
      body: (
        <>
          <Head kicker="Fantasma da temporada" />
          <div className="ghosts">
            <AvatarStack people={s.ghosts} size={s.ghosts.length > 3 ? 110 : 180} />
          </div>
          <div className="tv-winner-name" style={{ fontSize: "clamp(2.6rem, 6vw, 6rem)" }}>
            {namesOf(s.ghosts)}
          </div>
          <p className="tv-text" style={{ marginTop: "2vh" }}>
            {s.ghosts.length === 1 ? "não apareceu" : "não apareceram"} em nenhuma história. Estava{s.ghosts.length > 1 ? "m" : ""}{" "}
            na temporada?
          </p>
        </>
      ),
    },
    {
      id: "self",
      body: (
        <>
          <Head kicker="Amor-próprio" title="Quem se achou" />
          <div className="tv-stats two">
            <SelfList label={["se autoindicou", "se autoindicaram"]} items={s.selfNominators} unit={["vez", "vezes"]} />
            <SelfList label={["votou em si mesmo", "votaram em si mesmos"]} items={s.selfVotes} unit={["voto", "votos"]} />
          </div>
        </>
      ),
    },
    s.lastVoter && {
      id: "late",
      body: (
        <>
          <Head kicker="Mais enrolado da temporada" />
          <Spotlight
            people={[s.lastVoter.person]}
            line={`deu o último voto em ${new Date(s.lastVoter.at).toLocaleString("pt-BR", {
              timeZone: "America/Sao_Paulo",
              day: "2-digit",
              month: "2-digit",
              hour: "2-digit",
              minute: "2-digit",
            })}`}
          />
        </>
      ),
    },
    s.diCaprio.length > 0 && {
      id: "dicaprio",
      body: (
        <>
          <Head kicker="Prêmio DiCaprio · o eterno indicado" />
          <Spotlight
            people={[s.diCaprio[0].person]}
            line={
              <>
                indicado em {plural(s.diCaprio[0].count, "categoria", "categorias")}. Troféus: zero.
                {s.diCaprio.length > 1 && (
                  <>
                    <br />
                    <span style={{ opacity: 0.7 }}>
                      Menção honrosa: {s.diCaprio.slice(1).map((d) => `${first(d.person)} (${d.count})`).join(", ")}
                    </span>
                  </>
                )}
              </>
            }
          />
        </>
      ),
    },
    s.votesTotal.length > 0 && {
      id: "votes",
      body: (
        <>
          <Head kicker="Votos na conta" title="Quem mais recebeu votos" />
          <div className="tv-rank">
            {s.votesTotal.map((v, i) => (
              <div key={v.person.id} className="tv-rank-row" style={{ animationDelay: `${0.15 * i}s` }}>
                <span className="pos">{i + 1}</span>
                <AvatarStack people={[v.person]} size={64} />
                <span className="name">{v.person.name}</span>
                <span className="bar">
                  <span style={{ width: `${(v.count / s.votesTotal[0].count) * 100}%` }} />
                </span>
                <span className="count">{v.count}</span>
              </div>
            ))}
          </div>
        </>
      ),
    },
    s.trophies.length > 0 && {
      id: "trophies",
      flood: true,
      confetti: true,
      body: (
        <>
          <Head kicker={s.trophies.filter((t) => t.count === s.trophies[0].count).length > 1 ? "Colecionador de troféus · empate!" : "Colecionador de troféus"} />
          <Podium items={s.trophies} unit={["troféu", "troféus"]} />
        </>
      ),
    },
  ];
  return slides.filter((x): x is StatSlide => !!x);
}
