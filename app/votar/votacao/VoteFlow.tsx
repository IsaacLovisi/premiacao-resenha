"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Media, PersonRef, VoteBallot } from "@/lib/data";
import { vote } from "../../actions";
import { IconCheck } from "../../components/Icons";
import { AvatarStack, namesOf } from "../../components/People";
import { StoryCard, type StoryView, useToast } from "../../components/Story";
import { CategoryHero, type FlowCategory, FlowTop, HowItWorks, Instruction, useCategoryIntro } from "../FlowParts";

export interface VoteOption {
  id: string;
  people: string[];
  story: string;
  media: Media[];
}

export default function VoteFlow({
  cats,
  options,
  people,
  initialVotes,
  start,
  deadline,
}: {
  cats: FlowCategory[];
  options: Record<string, VoteOption[]>;
  people: PersonRef[];
  initialVotes: VoteBallot;
  start: number; // -1 shows "how it works" first
  deadline?: { at: number; label: string };
}) {
  const [index, setIndex] = useState(start);
  const [dir, setDir] = useState<"fwd" | "back">("fwd");
  const [votes, setVotes] = useState(initialVotes);
  const [intro, skipIntro] = useCategoryIntro(index, dir === "back");
  const toast = useToast();
  const byId = new Map(people.map((p) => [p.id, p]));
  const view = (o: VoteOption): StoryView => ({
    people: o.people.map((id) => byId.get(id)).filter((p): p is PersonRef => !!p),
    story: o.story,
    media: o.media,
  });
  const done = cats.filter((c) => votes[c.id]).length;

  useEffect(() => {
    if (index < 0) return;
    const url = new URL(window.location.href);
    url.searchParams.set("c", String(index));
    window.history.replaceState(null, "", url);
    window.scrollTo(0, 0);
  }, [index]);

  const go = (i: number) => {
    setDir(i >= index ? "fwd" : "back");
    setIndex(Math.max(0, Math.min(cats.length, i)));
  };

  // Tapping a story votes and moves on; only a failure is announced (and brings the person back).
  async function castVote(c: FlowCategory, at: number, o: VoteOption) {
    const prev = votes[c.id] ?? null;
    setVotes((v) => withVote(v, c.id, o.id));
    go(at + 1);
    const r = await vote(c.id, o.id);
    if (!r.ok) {
      setVotes((v) => withVote(v, c.id, prev));
      go(at);
      toast.show({ text: r.error, error: true });
    }
  }

  if (index < 0)
    return (
      <HowItWorks
        title="Como votar"
        onStart={() => go(0)}
        steps={[
          <>
            <strong>Uma categoria por vez.</strong> São {cats.length}.
          </>,
          <>
            Leia as histórias e toque em <strong>Votar nesta</strong> na que merece ganhar. O voto é salvo e você vai
            direto pra próxima.
          </>,
          <>
            Votou errado? Toque em <strong>Anterior</strong> pra voltar e escolha outra. Dá pra mudar até a votação
            fechar.
          </>,
          <>O voto é secreto. O resultado só aparece no dia, na TV.</>,
        ]}
      />
    );

  /* ---------- Finished ---------- */
  const cat = cats[index] as FlowCategory | undefined;
  if (!cat)
    return (
      <main className="container">
        <FlowTop cats={cats} index={cats.length} isDone={(id) => !!votes[id]} onJump={go} deadline={deadline} />
        <div className={`screen-in${dir === "back" ? " reverse" : ""}`}>
          <h1 style={{ marginTop: 16 }}>{done === cats.length ? "Votos enviados!" : "Chegou ao fim da lista"}</h1>
          <p className="help" style={{ fontSize: "1rem" }}>
            Você votou em {done} de {cats.length} categorias. Pra trocar um voto, toque na categoria.
          </p>
          <div className="list" style={{ marginTop: 20 }}>
            {cats.map((c, i) => {
              const o = options[c.id].find((x) => x.id === votes[c.id]);
              return (
                <button key={c.id} className="list-row" onClick={() => go(i)}>
                  <span className="grow">
                    <span className="muted small" style={{ display: "block" }}>
                      {c.name}
                    </span>
                    <strong className="ellipsis" style={{ display: "block" }}>
                      {o ? namesOf(view(o).people) : "Ainda não votou"}
                    </strong>
                  </span>
                  {o ? <AvatarStack people={view(o).people} size={32} /> : <span className="pill gold">Votar</span>}
                </button>
              );
            })}
          </div>
        </div>
        <div className="bottom-bar">
          <div className="inner">
            <Link className="btn lg" href="/votar">
              Voltar ao início
            </Link>
          </div>
        </div>
        {toast.node}
      </main>
    );

  /* ---------- Category ---------- */
  const current = votes[cat.id];
  return (
    <main className="container">
      <FlowTop cats={cats} index={index} isDone={(id) => !!votes[id]} onJump={go} deadline={deadline} />
      <div className={`screen-in${dir === "back" ? " reverse" : ""}`} key={cat.id}>
        <CategoryHero
          cat={cat}
          index={index}
          total={cats.length}
          intro={intro}
          onSkip={skipIntro}
          onPrev={index > 0 ? () => go(index - 1) : undefined}
          hint={`${options[cat.id].length} ${options[cat.id].length === 1 ? "história indicada" : "histórias indicadas"}`}
        />
        {!intro && (
          <div className="after-intro">
        <Instruction>
          {current ? (
            <>
              Seu voto está marcado. Pra trocar, toque em <strong>Votar nesta</strong> em outra história.
            </>
          ) : (
            <>
              Toque em <strong>Votar nesta</strong> na história que merece ganhar. Você vai direto pra próxima categoria.
            </>
          )}
        </Instruction>
        {options[cat.id].map((o) => (
          <StoryCard
            key={o.id}
            s={view(o)}
            selected={current === o.id}
            footer={
              current === o.id ? (
                <span className="pill done">
                  <IconCheck size={14} /> Seu voto
                </span>
              ) : (
                <button className="btn" onClick={() => castVote(cat, index, o)}>
                  Votar nesta
                </button>
              )
            }
          />
        ))}
          </div>
        )}
      </div>
      <div className="bottom-bar" style={{ visibility: intro ? "hidden" : undefined }}>
        <div className="inner">
          <button className="btn secondary" onClick={() => go(index + 1)}>
            {current ? "Próxima categoria" : "Pular esta categoria"}
          </button>
        </div>
      </div>
      {toast.node}
    </main>
  );
}

function withVote(v: VoteBallot, cat: string, id: string | null) {
  const next = { ...v };
  if (id) next[cat] = id;
  else delete next[cat];
  return next;
}
