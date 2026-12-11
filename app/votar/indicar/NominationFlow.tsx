"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MAX_MEDIA, MAX_STORY } from "@/lib/constants";
import type { Media, Nomination, NominationBallot, PersonRef } from "@/lib/data";
import { nominationKey } from "@/lib/keys";
import { nominate, restoreNomination, support } from "../../actions";
import { IconArrowLeft, IconCheck, IconImage, IconPen, IconPlay, IconX } from "../../components/Icons";
import { Avatar, namesOf } from "../../components/People";
import { StoryCard, type StoryView, useToast } from "../../components/Story";
import { uploadMedia } from "../../components/upload";
import { CategoryHero, type FlowCategory, FlowTop, HowItWorks, Instruction, useCategoryIntro } from "../FlowParts";

export interface OtherStory {
  key: string;
  people: string[];
  story: string;
  media: Media[];
}

// `done` resolves with the uploaded media (or null if it failed), so saving never has to wait for it.
type Upload = { id: string; preview: string; kind: Media["kind"]; pct: number; media?: Media; done?: Promise<Media | null> };
type Draft = { people: string[]; story: string; uploads: Upload[] };

export default function NominationFlow({
  cats,
  people,
  others,
  initialMine,
  start,
  blobMode,
}: {
  cats: FlowCategory[];
  people: PersonRef[];
  others: Record<string, OtherStory[]>;
  initialMine: NominationBallot;
  start: number; // -1 shows "how it works" first
  blobMode: "token" | "oidc" | null;
}) {
  const [index, setIndex] = useState(start);
  const [dir, setDir] = useState<"fwd" | "back">("fwd");
  const [mine, setMine] = useState(initialMine);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [intro, skipIntro] = useCategoryIntro(index, dir === "back");
  const toast = useToast();
  const mineRef = useRef(mine);
  useEffect(() => {
    mineRef.current = mine;
  }, [mine]);

  // Files still uploading after their story was saved. Warn before the tab closes while any are left.
  const [background, setBackground] = useState(0);
  useEffect(() => {
    if (!background) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [background]);

  // When the remaining uploads of a saved story finish, attach them to it — unless it was replaced meanwhile.
  function finishInBackground(c: FlowCategory, saved: Nomination, pending: Upload[]) {
    setBackground((n) => n + pending.length);
    Promise.all(pending.map((u) => u.done!)).then(async (results) => {
      setBackground((n) => n - pending.length);
      const extra = results.filter((m): m is Media => !!m);
      const current = mineRef.current[c.id];
      if (!extra.length || !current || nominationKey(current.people, current.story) !== nominationKey(saved.people, saved.story))
        return;
      const next = { ...current, media: [...(current.media ?? []), ...extra].slice(0, MAX_MEDIA) };
      setMine((m) => withNomination(m, c.id, next));
      const r = await nominate(c.id, { people: next.people, story: next.story, media: next.media });
      if (!r.ok) toast.show({ text: `Não deu pra anexar a mídia em ${c.name}.`, error: true });
    });
  }
  const byId = new Map(people.map((p) => [p.id, p]));
  const view = (s: { people: string[]; story: string; media?: Media[] }): StoryView => ({
    people: s.people.map((id) => byId.get(id)).filter((p): p is PersonRef => !!p),
    story: s.story,
    media: s.media ?? [],
  });
  const done = cats.filter((c) => mine[c.id]).length;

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

  // Saves optimistically and moves on; only a failure is announced (and brings the person back).
  async function save(c: FlowCategory, at: number, next: Nomination | null, run: () => ReturnType<typeof nominate>) {
    const prev = mine[c.id] ?? null;
    setMine((m) => withNomination(m, c.id, next));
    const r = await run();
    if (!r.ok) {
      setMine((m) => withNomination(m, c.id, prev));
      go(at);
      toast.show({ text: r.error, error: true });
    }
  }

  if (index < 0)
    return (
      <HowItWorks
        title="Como indicar"
        onStart={() => go(0)}
        steps={[
          <>
            <strong>Uma categoria por vez.</strong> São {cats.length}, leva uns 5 minutos.
          </>,
          <>
            Se alguém já contou a história que você ia contar, toque em <strong>Escolher esta</strong>. Se não, toque em{" "}
            <strong>Escrever minha história</strong>.
          </>,
          <>
            Não lembra de ninguém pra categoria? Toque em <strong>Pular</strong>. Dá pra voltar e mudar tudo depois.
          </>,
          <>Ninguém vê quem indicou o quê.</>,
        ]}
      />
    );

  /* ---------- Finished ---------- */
  const cat = cats[index] as FlowCategory | undefined;
  if (!cat) {
    const missing = cats.map((c, i) => ({ c, i })).filter(({ c }) => !mine[c.id]);
    return (
      <main className="container">
        <FlowTop cats={cats} index={cats.length} isDone={(id) => !!mine[id]} onJump={go} />
        <div className={`screen-in${dir === "back" ? " reverse" : ""}`}>
          <h1 style={{ marginTop: 16 }}>{missing.length ? "Chegou ao fim da lista" : "Tudo indicado!"}</h1>
          <p className="help" style={{ fontSize: "1rem" }}>
            Suas indicações já estão salvas: {done} de {cats.length} categorias. Você pode mudar qualquer uma até o
            organizador fechar as indicações.
          </p>
          {missing.length > 0 && (
            <div className="section">
              <h2>Faltaram {missing.length}</h2>
              <p className="help" style={{ marginBottom: 12 }}>
                Toque numa categoria pra indicar agora.
              </p>
              <div className="list">
                {missing.map(({ c, i }) => (
                  <button key={c.id} className="list-row" onClick={() => go(i)}>
                    <span className="num">{i + 1}</span>
                    <span className="grow">{c.name}</span>
                    <span className="pill gold">Indicar</span>
                  </button>
                ))}
              </div>
            </div>
          )}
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
  }

  /* ---------- Category ---------- */
  const list = others[cat.id] ?? [];
  const my = mine[cat.id];
  const myKey = my ? nominationKey(my.people, my.story) : null;
  const myIsOwn = my && !list.some((s) => s.key === myKey);

  const choose = (s: OtherStory) => {
    go(index + 1);
    save(cat, index, { people: s.people, story: s.story, media: s.media }, () => support(cat.id, s.key));
  };

  const openDraft = (fromMine: boolean) =>
    setDraft({
      people: fromMine && my ? my.people : [],
      story: fromMine && my ? my.story : "",
      uploads:
        fromMine && my
          ? (my.media ?? []).map((m) => ({ id: m.url, preview: m.url, kind: m.kind, pct: 100, media: m }))
          : [],
    });

  return (
    <main className="container">
      <FlowTop cats={cats} index={index} isDone={(id) => !!mine[id]} onJump={go} />
      {background > 0 && (
        <div className="bg-upload" role="status">
          <span className="spinner" /> Enviando {background} {background === 1 ? "arquivo" : "arquivos"}… não feche esta página
        </div>
      )}
      <div className={`screen-in${dir === "back" ? " reverse" : ""}`} key={cat.id}>
        <CategoryHero
          cat={cat}
          index={index}
          total={cats.length}
          intro={intro}
          onSkip={skipIntro}
          onPrev={index > 0 ? () => go(index - 1) : undefined}
          hint={list.length ? `${list.length} ${list.length === 1 ? "história já indicada" : "histórias já indicadas"}` : "Ninguém indicou ainda"}
        />

        {!intro && (
          <div className="after-intro">
        {myIsOwn && (
          <div className="card" style={{ borderColor: "var(--ok)", marginTop: 18 }}>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span className="pill done">
                <IconCheck size={14} /> Sua indicação
              </span>
              <span className="row" style={{ gap: 4 }}>
                <button className="btn text sm" onClick={() => openDraft(true)}>
                  Editar
                </button>
                <button
                  className="btn text sm"
                  onClick={() => save(cat, index, null, () => restoreNomination(cat.id, null))}
                >
                  Remover
                </button>
              </span>
            </div>
            <StoryCard s={view(my)} />
          </div>
        )}

        <Instruction>
          {list.length ? (
            <>
              Alguém já contou a história que você ia contar? Toque em <strong>Escolher esta</strong>. Se não, toque em{" "}
              <strong>Escrever minha história</strong> lá embaixo.
            </>
          ) : (
            <>
              Ninguém indicou nada aqui ainda. Toque em <strong>Escrever minha história</strong> lá embaixo, ou em{" "}
              <strong>Pular</strong>.
            </>
          )}
        </Instruction>

        {list.length > 0 && (
          <div className="section" style={{ marginTop: 22 }}>
            <h2>
              Histórias já indicadas <span className="muted">({list.length})</span>
            </h2>
            {list.map((s) => {
              const isMine = s.key === myKey;
              return (
                <StoryCard
                  key={s.key}
                  s={view(s)}
                  selected={isMine}
                  footer={
                    isMine ? (
                      <span className="pill done">
                        <IconCheck size={14} /> Você escolheu esta
                      </span>
                    ) : (
                      <button className="btn" onClick={() => choose(s)}>
                        Escolher esta
                      </button>
                    )
                  }
                />
              );
            })}
          </div>
        )}
          </div>
        )}
      </div>

      <div className="bottom-bar" style={{ visibility: intro ? "hidden" : undefined }}>
        <div className="inner">
          <button className="btn secondary" onClick={() => go(index + 1)} style={{ flex: "0 0 auto" }}>
            {my ? "Próxima" : "Pular"}
          </button>
          <button className={my ? "btn secondary" : "btn"} onClick={() => openDraft(false)}>
            <IconPen /> Escrever minha história
          </button>
        </div>
      </div>

      {draft && (
        <WriteStory
          cat={cat}
          people={people}
          draft={draft}
          setDraft={setDraft}
          blobMode={blobMode}
          onError={(text) => toast.show({ text, error: true })}
          onSubmit={(d) => {
            // Save right away with what's already up; the rest is attached when it finishes.
            const media = d.uploads.flatMap((u) => (u.media ? [u.media] : []));
            const pending = d.uploads.filter((u) => !u.media && u.done);
            const saved = { people: d.people, story: d.story, media };
            setDraft(null);
            go(index + 1);
            save(cat, index, saved, () => nominate(cat.id, saved));
            if (pending.length) finishInBackground(cat, saved, pending);
          }}
        />
      )}
      {toast.node}
    </main>
  );
}

function withNomination(b: NominationBallot, cat: string, n: Nomination | null) {
  const next = { ...b };
  if (n) next[cat] = n;
  else delete next[cat];
  return next;
}

/* ---------- Write a story: one form, three numbered fields ---------- */

function WriteStory({
  cat,
  people,
  draft: d,
  setDraft,
  onSubmit,
  onError,
  blobMode,
}: {
  cat: FlowCategory;
  people: PersonRef[];
  draft: Draft;
  setDraft: (u: Draft | null | ((prev: Draft | null) => Draft | null)) => void;
  onSubmit: (d: Draft) => void;
  onError: (text: string) => void;
  blobMode: "token" | "oidc" | null;
}) {
  const file = useRef<HTMLInputElement>(null);
  const uploading = d.uploads.some((u) => !u.media);
  const chosen = people.filter((p) => d.people.includes(p.id));
  const [query, setQuery] = useState("");
  const fold = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  // While searching, keep the already-chosen people visible so they can be unticked.
  const shown = query.trim()
    ? people.filter((p) => d.people.includes(p.id) || fold(p.name).includes(fold(query.trim())))
    : people;

  const toggle = (id: string) =>
    setDraft({ ...d, people: d.people.includes(id) ? d.people.filter((x) => x !== id) : [...d.people, id] });

  const patchUpload = (id: string, patch: Partial<Upload> | null) =>
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            uploads: patch
              ? prev.uploads.map((u) => (u.id === id ? { ...u, ...patch } : u))
              : prev.uploads.filter((u) => u.id !== id),
          }
        : prev,
    );

  const addFiles = (files: FileList) => {
    const room = MAX_MEDIA - d.uploads.length;
    const picked = [...files].slice(0, room);
    if (files.length > room) onError(`Dá pra anexar até ${MAX_MEDIA} fotos ou vídeos.`);
    const fresh: Upload[] = picked.map((f) => {
      const id = crypto.randomUUID();
      const done = uploadMedia(f, blobMode, (pct) => patchUpload(id, { pct }))
        .then((media) => {
          patchUpload(id, { media, pct: 100 });
          return media;
        })
        .catch((e: Error) => {
          patchUpload(id, null);
          onError(e.message || "Não deu pra enviar esse arquivo.");
          return null;
        });
      return { id, preview: URL.createObjectURL(f), kind: f.type.startsWith("video/") ? "video" : "image", pct: 0, done };
    });
    setDraft({ ...d, uploads: [...d.uploads, ...fresh] });
  };

  return (
    <div className="sheet">
      <div className="sheet-scroll">
      <div className="container sheet-body">
        <div className="page-head">
          <button className="back" onClick={() => setDraft(null)}>
            <IconArrowLeft size={18} /> Cancelar
          </button>
        </div>
        <div className="cat-title" style={{ marginTop: 0 }}>
          <span className="tag">{cat.name}</span>
          <h1>Escrever minha história</h1>
        </div>

        <div className="field" style={{ marginTop: 24 }}>
          <div className="field-title">
            <span className="num">1</span> Quem participou?
          </div>
          <p className="field-help">Toque em uma ou mais pessoas.</p>
          {people.length > 12 && (
            <input
              type="text"
              className="face-search"
              placeholder="Buscar pelo nome"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          )}
          {chosen.length > 0 && (
            <p className="small" style={{ margin: "0 0 10px" }}>
              Escolhidos: <strong>{namesOf(chosen)}</strong>
            </p>
          )}
          <div className="faces">
            {shown.map((p) => (
              <button key={p.id} className="face" aria-pressed={d.people.includes(p.id)} onClick={() => toggle(p.id)}>
                <Avatar person={p} size={52} />
                <span className="check">
                  <IconCheck size={14} />
                </span>
                <span className="ellipsis" style={{ maxWidth: "100%" }}>
                  {p.name}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <div className="field-title">
            <span className="num">2</span> O que aconteceu?
          </div>
          <p className="field-help">Conte do seu jeito. É isso que aparece na votação e na TV.</p>
          <textarea
            rows={5}
            maxLength={MAX_STORY}
            value={d.story}
            onChange={(e) => setDraft({ ...d, story: e.target.value })}
            placeholder={chosen.length ? `O que ${namesOf(chosen)} aprontou?` : "Escreva aqui"}
          />
        </div>

        <div className="field">
          <div className="field-title">
            <span className="num">3</span> Fotos ou vídeos{" "}
            <span className="muted" style={{ fontWeight: 500 }}>
              (opcional)
            </span>
          </div>
          <p className="field-help">Até {MAX_MEDIA} arquivos. Toque no quadrado pra escolher da galeria.</p>
          <div className="media-strip" style={{ marginTop: 0 }}>
            {d.uploads.map((u) => (
              <div key={u.id} className="media-thumb">
                {u.kind === "video" ? (
                  <>
                    <video src={u.preview} muted playsInline preload="metadata" />
                    <span className="play">
                      <IconPlay />
                    </span>
                  </>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={u.preview} alt="" />
                )}
                {!u.media && <span className="bar" style={{ width: `${Math.max(8, u.pct)}%` }} />}
                <button className="remove" onClick={() => patchUpload(u.id, null)} aria-label="Remover">
                  <IconX size={14} />
                </button>
              </div>
            ))}
            {d.uploads.length < MAX_MEDIA && (
              <button className="media-add" onClick={() => file.current?.click()}>
                <IconImage />
                Adicionar
              </button>
            )}
          </div>
          <input
            ref={file}
            type="file"
            accept="image/*,video/*"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files?.length) addFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </div>
      </div>
      </div>

      <div className="sheet-bar">
        <div className="inner" style={{ flexDirection: "column", alignItems: "stretch", gap: 6 }}>
          {!d.people.length && (
            <span className="muted small" style={{ textAlign: "center" }}>
              Escolha pelo menos uma pessoa no passo 1
            </span>
          )}
          {uploading && d.people.length > 0 && (
            <span className="muted small" style={{ textAlign: "center" }}>
              Pode salvar: os arquivos terminam de enviar sozinhos.
            </span>
          )}
          <button className="btn lg" disabled={!d.people.length} onClick={() => onSubmit(d)}>
            Salvar e ir para a próxima
          </button>
        </div>
      </div>
    </div>
  );
}
