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
import { type UploadStage, uploadMedia } from "../../components/upload";
import { CategoryHero, type FlowCategory, FlowTop, HowItWorks, Instruction, useCategoryIntro } from "../FlowParts";

export interface OtherStory {
  key: string;
  people: string[];
  story: string;
  media: Media[];
}

// Every attached file lives here (not inside the editor), so a story can be saved, reopened and edited
// while its files are still compressing/uploading. `done` resolves with the media, or null if it failed.
type FileItem = {
  id: string;
  preview: string;
  kind: Media["kind"];
  pct: number;
  stage?: UploadStage;
  media?: Media;
  done: Promise<Media | null>;
};
type Draft = { people: string[]; story: string; files: string[] };

export default function NominationFlow({
  cats,
  people,
  others,
  initialMine,
  start,
  deadline,
  blobMode,
}: {
  cats: FlowCategory[];
  people: PersonRef[];
  others: Record<string, OtherStory[]>;
  initialMine: NominationBallot;
  start: number; // -1 shows "how it works" first
  deadline?: { at: number; label: string };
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

  const [files, setFiles] = useState<Record<string, FileItem>>({});
  const filesRef = useRef(files);
  // Which files belong to each category's saved story (including ones still uploading).
  const [attached, setAttached] = useState<Record<string, string[]>>({});
  const attachedRef = useRef(attached);
  useEffect(() => {
    filesRef.current = files;
    attachedRef.current = attached;
  }, [files, attached]);
  const watching = useRef(new Set<string>());

  const patchFile = (id: string, patch: Partial<FileItem> | null) =>
    setFiles((f) => {
      if (!f[id]) return f;
      const next = { ...f };
      if (patch) next[id] = { ...f[id], ...patch };
      else delete next[id];
      return next;
    });

  // Starts compressing + uploading right away; returns the new file ids.
  function addFiles(list: File[]) {
    const items = list.map((f): FileItem => {
      const id = crypto.randomUUID();
      const done = uploadMedia(f, blobMode, (pct, stage) => patchFile(id, { pct, stage }))
        .then((media) => {
          patchFile(id, { media, pct: 100 });
          return media;
        })
        .catch((e: Error) => {
          patchFile(id, null);
          toast.show({ text: e.message || "Não deu pra enviar esse arquivo.", error: true });
          return null;
        });
      return { id, preview: URL.createObjectURL(f), kind: f.type.startsWith("video/") ? "video" : "image", pct: 0, done };
    });
    setFiles((f) => ({ ...f, ...Object.fromEntries(items.map((i) => [i.id, i])) }));
    return items.map((i) => i.id);
  }

  // Media that is already saved (from the server, or copied from another story) as ready-made items.
  function itemsFor(media: Media[] = []) {
    const items = media.map((m): FileItem => ({ id: m.url, preview: m.url, kind: m.kind, pct: 100, media: m, done: Promise.resolve(m) }));
    setFiles((f) => ({ ...f, ...Object.fromEntries(items.map((i) => [i.id, i])) }));
    return items.map((i) => i.id);
  }

  // When a file of a saved story finishes, re-save that story with every file it still has attached.
  function watch(c: FlowCategory, item: FileItem) {
    const tag = `${c.id}|${item.id}`;
    if (watching.current.has(tag)) return;
    watching.current.add(tag);
    item.done.then(async (media) => {
      watching.current.delete(tag);
      const ids = attachedRef.current[c.id];
      const current = mineRef.current[c.id];
      if (!media || !ids?.includes(item.id) || !current) return;
      const all = ids
        .map((id) => (id === item.id ? media : filesRef.current[id]?.media))
        .filter((m): m is Media => !!m)
        .slice(0, MAX_MEDIA);
      const next = { ...current, media: all };
      setMine((m) => withNomination(m, c.id, next));
      const r = await nominate(c.id, { people: next.people, story: next.story, media: all });
      if (!r.ok) toast.show({ text: `Não deu pra anexar a mídia em ${c.name}.`, error: true });
    });
  }

  // Files of saved stories that are still on their way. Warn before the tab closes while any are left.
  const background = new Set(Object.values(attached).flat().filter((id) => files[id] && !files[id].media)).size;
  useEffect(() => {
    if (!background) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [background]);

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
        <FlowTop cats={cats} index={cats.length} isDone={(id) => !!mine[id]} onJump={go} deadline={deadline} />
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
    setAttached((a) => ({ ...a, [cat.id]: [] }));
    go(index + 1);
    save(cat, index, { people: s.people, story: s.story, media: s.media }, () => support(cat.id, s.key));
  };

  const openDraft = (fromMine: boolean) =>
    setDraft({
      people: fromMine && my ? my.people : [],
      story: fromMine && my ? my.story : "",
      // Reopening shows every file of the saved story, including those still uploading.
      files: fromMine && my ? (attached[cat.id] ?? itemsFor(my.media)) : [],
    });

  return (
    <main className="container">
      <FlowTop cats={cats} index={index} isDone={(id) => !!mine[id]} onJump={go} deadline={deadline} />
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
                  onClick={() => {
                    setAttached((a) => ({ ...a, [cat.id]: [] }));
                    save(cat, index, null, () => restoreNomination(cat.id, null));
                  }}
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
          files={files}
          onAddFiles={addFiles}
          onError={(text) => toast.show({ text, error: true })}
          onSubmit={(d) => {
            // Save right away with what's already up; the rest is attached as each file finishes.
            const items = d.files.map((id) => files[id]).filter((i): i is FileItem => !!i);
            const media = items.flatMap((i) => (i.media ? [i.media] : []));
            const saved = { people: d.people, story: d.story, media };
            setAttached((a) => ({ ...a, [cat.id]: items.map((i) => i.id) }));
            setDraft(null);
            go(index + 1);
            save(cat, index, saved, () => nominate(cat.id, saved));
            items.filter((i) => !i.media).forEach((i) => watch(cat, i));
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
  files,
  onAddFiles,
  onSubmit,
  onError,
}: {
  cat: FlowCategory;
  people: PersonRef[];
  draft: Draft;
  setDraft: (u: Draft | null) => void;
  files: Record<string, FileItem>;
  onAddFiles: (list: File[]) => string[];
  onSubmit: (d: Draft) => void;
  onError: (text: string) => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const attachedFiles = d.files.map((id) => files[id]).filter((f): f is FileItem => !!f);
  const uploading = attachedFiles.some((f) => !f.media);
  const chosen = people.filter((p) => d.people.includes(p.id));
  const [query, setQuery] = useState("");
  const fold = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  // While searching, keep the already-chosen people visible so they can be unticked.
  const shown = query.trim()
    ? people.filter((p) => d.people.includes(p.id) || fold(p.name).includes(fold(query.trim())))
    : people;

  const toggle = (id: string) =>
    setDraft({ ...d, people: d.people.includes(id) ? d.people.filter((x) => x !== id) : [...d.people, id] });

  const addFiles = (list: FileList) => {
    const room = MAX_MEDIA - attachedFiles.length;
    const picked = [...list].slice(0, room);
    if (list.length > room) onError(`Dá pra anexar até ${MAX_MEDIA} fotos ou vídeos.`);
    setDraft({ ...d, files: [...d.files, ...onAddFiles(picked)] });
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
            rows={7}
            maxLength={MAX_STORY}
            value={d.story}
            onChange={(e) => setDraft({ ...d, story: e.target.value })}
            placeholder={chosen.length ? `O que ${namesOf(chosen)} aprontou?` : "Escreva aqui"}
          />
          <p className="small muted" style={{ textAlign: "right", margin: "4px 0 0" }}>
            {d.story.length} / {MAX_STORY}
          </p>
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
            {attachedFiles.map((u) => (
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
                {!u.media && (
                  <>
                    <span className="up-label">
                      {u.stage === "compressing" ? "Comprimindo" : "Enviando"} {Math.round(u.pct)}%
                    </span>
                    <span className="bar" style={{ width: `${Math.max(8, u.pct)}%` }} />
                  </>
                )}
                <button
                  className="remove"
                  onClick={() => setDraft({ ...d, files: d.files.filter((id) => id !== u.id) })}
                  aria-label="Remover"
                >
                  <IconX size={14} />
                </button>
              </div>
            ))}
            {attachedFiles.length < MAX_MEDIA && (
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
