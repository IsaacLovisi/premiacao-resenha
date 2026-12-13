import Link from "next/link";
import { headers } from "next/headers";
import { blobEnabled, blobUsage } from "@/lib/blob";
import { BLOB_LIMIT_BYTES, BLOB_SAFE_BYTES } from "@/lib/constants";
import { isAdmin } from "@/lib/auth";
import {
  type Participant,
  type PersonRef,
  type Phase,
  CUSTOM_SOUNDS,
  BUNDLED_SOUNDS,
  mergeableCount,
  customSoundUrls,
  uploadedSounds,
  getAllNominations,
  getAllVotes,
  getCategories,
  getFinalists,
  getParticipants,
  getResults,
  getSettings,
  toRef,
} from "@/lib/data";
import { IconCheck, IconTrophy } from "../components/Icons";
import { Avatar, AvatarStack, PeoplePicker, namesOf } from "../components/People";
import PhotoUpload from "../components/PhotoUpload";
import {
  addCategory,
  addFinalist,
  addPeople,
  adminLogout,
  deleteCategory,
  deletePerson,
  editFinalist,
  generateFinalists,
  cleanUnusedMedia,
  mergeSamePeople,
  recalcResults,
  removeSound,
  resetPin,
  removeFinalist,
  resetAll,
  setPhase,
  uploadPhotoFor,
  uploadSound,
} from "./actions";
import ScheduleCard from "./ScheduleCard";
import { AdminLogin, ConfirmButton, CopyButton, SoundUpload } from "./ui";

export const dynamic = "force-dynamic";

const STEPS = ["Indicações", "Revisar histórias", "Votação", "Cerimônia"];
const STEP_OF: Record<Phase, number> = { indicacoes: 0, curadoria: 1, votacao: 2, encerrado: 3, revelado: 3 };
type Tab = "andamento" | "participantes" | "historias" | "categorias" | "avancado";

function PhaseForm({
  phase,
  children,
  confirm,
  className = "btn",
}: {
  phase: Phase;
  children: React.ReactNode;
  confirm?: string;
  className?: string;
}) {
  return (
    <form action={setPhase}>
      <input type="hidden" name="phase" value={phase} />
      {confirm ? (
        <ConfirmButton className={className} message={confirm}>
          {children}
        </ConfirmButton>
      ) : (
        <button className={className}>{children}</button>
      )}
    </form>
  );
}

function Todo({ done, children }: { done: boolean; children: React.ReactNode }) {
  return (
    <div className="list-row" style={{ alignItems: "flex-start" }}>
      <span className={`pill ${done ? "done" : ""}`} style={{ width: 26, height: 26, padding: 0, justifyContent: "center" }}>
        {done ? <IconCheck size={14} /> : ""}
      </span>
      <span className="grow">{children}</span>
    </div>
  );
}

const mb = (b: number) => `${(b / 1024 / 1024).toFixed(b < 100 * 1024 * 1024 ? 1 : 0)} MB`;

// Fotos e vídeos das histórias ficam no Vercel Blob (plano grátis: 1 GB). Shown only on the "Avançado" tab
// because counting the files is a billed operation.
async function StorageCard() {
  if (!blobEnabled())
    return (
      <div className="msg err" style={{ marginBottom: 32 }}>
        O armazenamento de fotos e vídeos (Vercel Blob) não está conectado. Sem ele ninguém consegue anexar mídia nas
        histórias.
      </div>
    );
  const usage = await blobUsage();
  const used = usage?.bytes ?? 0;
  const pct = Math.min(100, (used / BLOB_LIMIT_BYTES) * 100);
  return (
    <section style={{ marginBottom: 32 }}>
      <h2>Espaço para fotos e vídeos</h2>
      <p className="help" style={{ marginBottom: 12 }}>
        Plano grátis do Vercel: 1 GB guardado e 10 GB de visualizações por mês. Se passar, o Vercel trava tudo por 30
        dias, então o app para de aceitar uploads em {mb(BLOB_SAFE_BYTES)}.
      </p>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}>
        <strong>
          {mb(used)} de 1 GB
        </strong>
        <span className="muted small">{usage?.count ?? 0} arquivos</span>
      </div>
      <div className="progress" style={{ marginBottom: 12 }}>
        <div style={{ width: `${pct}%`, background: used > BLOB_SAFE_BYTES * 0.8 ? "var(--danger)" : undefined }} />
      </div>
      <form action={cleanUnusedMedia} className="row" style={{ justifyContent: "space-between" }}>
        <span className="muted small" style={{ flex: "1 1 260px" }}>
          Apaga fotos e vídeos de histórias que foram trocadas ou removidas. Melhor usar depois de fechar as indicações.
        </span>
        <ConfirmButton className="btn secondary sm" message="Apagar todas as fotos e vídeos que não estão em nenhuma história?">
          Limpar mídias não usadas
        </ConfirmButton>
      </form>
    </section>
  );
}

export default async function Admin({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  if (!(await isAdmin())) {
    return (
      <main className="container" style={{ paddingTop: "12vh" }}>
        <span className="medal" style={{ width: 56, height: 56 }}>
          <IconTrophy size={28} />
        </span>
        <h1 style={{ marginTop: 20 }}>Painel do organizador</h1>
        <p className="help" style={{ fontSize: "1rem", marginBottom: 20 }}>
          Digite a senha do organizador.
        </p>
        <AdminLogin />
      </main>
    );
  }

  const [{ phase, schedule = {} }, cats, participants, noms, votes, finalists, results, sounds, uploaded] = await Promise.all([
    getSettings(),
    getCategories(),
    getParticipants(),
    getAllNominations(),
    getAllVotes(),
    getFinalists(),
    getResults(),
    customSoundUrls(),
    uploadedSounds(),
  ]);
  const people = participants.map(toRef);
  const byId = new Map(people.map((p) => [p.id, p]));
  const refs = (ids: string[]) => ids.map((id) => byId.get(id)).filter((p): p is PersonRef => !!p);

  const h = await headers();
  const base = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const linkOf = (p: Participant) => `${base}/entrar/${p.code}`;

  const step = STEP_OF[phase];
  const tracking = phase === "indicacoes" || phase === "votacao";
  const source = phase === "votacao" ? votes : noms;
  const took = (p: Participant) => Object.keys(source[p.id] ?? {}).length;
  const doneCount = participants.filter((p) => took(p) > 0).length;
  const missing = participants.filter((p) => took(p) === 0);
  const verb = phase === "votacao" ? "votar" : "indicar";
  const reminder = missing
    .map((p) => `Oi ${p.name.split(/\s+/)[0]}! Falta você ${verb} na Premiação da Resenha: ${linkOf(p)}`)
    .join("\n\n");
  const allLinks = participants.map((p) => `${p.name}: ${linkOf(p)}`).join("\n");
  const storyCount = cats.reduce((n, c) => n + (finalists[c.id]?.length ?? 0), 0);

  const mergeable = mergeableCount(finalists);
  const mergeNotice = mergeable > 0 && phase !== "indicacoes" && (
    <form action={mergeSamePeople} className="card soft" style={{ marginBottom: 16 }}>
      <strong>
        {mergeable === 1 ? "1 opção pode ser juntada" : `${mergeable} opções podem ser juntadas`}
      </strong>
      <p className="help" style={{ margin: "4px 0 12px" }}>
        A lista foi montada antes da regra de juntar. Indicações sem texto entram no card que já tem a história da mesma
        pessoa (com as fotos e vídeos), e histórias iguais viram uma só. Histórias diferentes continuam separadas. Quem
        já votou numa opção juntada continua contando pra opção que ficou.
      </p>
      <ConfirmButton className="btn" message={`Juntar ${mergeable} ${mergeable === 1 ? "opção" : "opções"}? Histórias diferentes continuam separadas e os votos são mantidos.`}>
        Juntar indicações repetidas
      </ConfirmButton>
    </form>
  );
  const showStories = phase !== "indicacoes";
  const asked = (await searchParams).aba as Tab | undefined;
  const tab: Tab = asked && (asked !== "historias" || showStories) ? asked : "andamento";
  const tabs: [Tab, string, number | null][] = [
    ["andamento", "O que fazer agora", null],
    ["participantes", "Participantes", participants.length],
    ...(showStories ? ([["historias", "Histórias", storyCount]] as [Tab, string, number][]) : []),
    ["categorias", "Categorias", cats.length],
    ["avancado", "Avançado", null],
  ];

  return (
    <main className="container wide">
      <div className="page-head">
        <span className="brand">
          <span className="medal">
            <IconTrophy />
          </span>
          Painel do organizador
        </span>
        <form action={adminLogout}>
          <button className="btn text sm">Sair</button>
        </form>
      </div>

      <div className="steps" aria-label="Etapas">
        {STEPS.map((name, i) => (
          <div key={name} className={`step${i < step ? " done" : i === step ? " current" : ""}`}>
            <div className="bar" />
            <div className="name">
              {i + 1}. {name}
            </div>
          </div>
        ))}
      </div>

      <nav className="tabs">
        {tabs.map(([id, label, count]) => (
          <Link key={id} href={`/admin?aba=${id}`} className={`tab${tab === id ? " on" : ""}`}>
            {label}
            {count !== null && <span className="count">{count}</span>}
          </Link>
        ))}
      </nav>

      {/* ================= O que fazer agora ================= */}
      {tab === "andamento" && (
        <>
          {mergeNotice}
          <section className="card raised" style={{ padding: 22 }}>
            <span className="pill gold">
              Etapa {step + 1} de 4 · {STEPS[step]}
            </span>

            {phase === "indicacoes" && (
              <>
                <h1 style={{ marginTop: 12 }}>Hora de juntar as indicações</h1>
                <p className="help" style={{ fontSize: "1rem" }}>
                  Cada amigo entra pelo próprio link e indica histórias nas categorias. Quando todo mundo tiver indicado,
                  feche as indicações.
                </p>
                <div className="list" style={{ marginTop: 16 }}>
                  <Todo done={participants.length > 0}>
                    <strong>Cadastrar os participantes</strong>
                    <div className="muted small">
                      {participants.length ? `${participants.length} cadastrados. ` : "Ninguém cadastrado ainda. "}
                      <Link href="/admin?aba=participantes">Ir para Participantes</Link>
                    </div>
                  </Todo>
                  <Todo done={doneCount > 0}>
                    <strong>Mandar o link de cada um no privado</strong>
                    <div className="muted small">
                      Na aba <Link href="/admin?aba=participantes">Participantes</Link> tem o botão “Copiar link” de cada
                      pessoa.
                    </div>
                  </Todo>
                  <Todo done={participants.length > 0 && missing.length === 0}>
                    <strong>Esperar todo mundo indicar</strong>
                    <div className="muted small">
                      {doneCount} de {participants.length} já indicaram.
                    </div>
                  </Todo>
                </div>
                <div className="row" style={{ marginTop: 20 }}>
                  <form action={generateFinalists}>
                    <ConfirmButton
                      className="btn lg"
                      message="Fechar as indicações? Ninguém mais consegue indicar e você passa a revisar as histórias."
                    >
                      Fechar indicações e revisar histórias
                    </ConfirmButton>
                  </form>
                </div>
              </>
            )}

            {phase === "curadoria" && (
              <>
                <h1 style={{ marginTop: 12 }}>Revise as histórias antes da votação</h1>
                <p className="help" style={{ fontSize: "1rem" }}>
                  As indicações estão fechadas e viraram {storyCount} histórias. Na aba{" "}
                  <Link href="/admin?aba=historias">Histórias</Link> você pode corrigir texto, remover repetidas ou
                  adicionar alguma. Quando estiver tudo certo, abra a votação.
                </p>
                <div className="row" style={{ marginTop: 20 }}>
                  <PhaseForm phase="votacao" className="btn lg" confirm="Abrir a votação para todo mundo?">
                    Abrir votação
                  </PhaseForm>
                  <Link className="btn secondary lg" href="/admin?aba=historias">
                    Ver histórias
                  </Link>
                </div>
                <div className="row" style={{ marginTop: 14 }}>
                  <PhaseForm phase="indicacoes" className="btn text sm">
                    Voltar para indicações
                  </PhaseForm>
                </div>
              </>
            )}

            {phase === "votacao" && (
              <>
                <h1 style={{ marginTop: 12 }}>Votação aberta</h1>
                <p className="help" style={{ fontSize: "1rem" }}>
                  Todo mundo vota pelo mesmo link de antes. Você só vê quem já votou, nunca em quem. Quando todos
                  votarem, encerre e o resultado fica guardado até a cerimônia.
                </p>
                <div className="row" style={{ marginTop: 20 }}>
                  <PhaseForm
                    phase="encerrado"
                    className="btn lg"
                    confirm="Encerrar a votação? O resultado fica guardado e ninguém mais vota."
                  >
                    Encerrar votação e guardar resultado
                  </PhaseForm>
                </div>
                <div className="row" style={{ marginTop: 14 }}>
                  <PhaseForm phase="curadoria" className="btn text sm" confirm="Pausar a votação pra editar as histórias?">
                    Pausar e voltar a revisar histórias
                  </PhaseForm>
                </div>
              </>
            )}

            {(phase === "encerrado" || phase === "revelado") && (
              <>
                <h1 style={{ marginTop: 12 }}>Tudo pronto pra cerimônia</h1>
                <p className="help" style={{ fontSize: "1rem" }}>
                  O resultado está guardado
                  {results &&
                    ` desde ${new Date(results.savedAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })}`}
                  . No dia, abra a cerimônia num notebook ligado na TV e aperte F pra tela cheia. Espaço avança, ← volta.
                </p>
                <div className="row" style={{ marginTop: 20 }}>
                  <Link className="btn lg" href="/admin/cerimonia">
                    Abrir cerimônia
                  </Link>
                  {phase === "encerrado" ? (
                    <PhaseForm
                      phase="revelado"
                      className="btn secondary lg"
                      confirm="Liberar o placar completo pra todo mundo ver no celular? Faça isso só depois da cerimônia."
                    >
                      Depois da cerimônia: liberar resultados
                    </PhaseForm>
                  ) : (
                    <PhaseForm phase="encerrado" className="btn secondary lg">
                      Esconder resultados de novo
                    </PhaseForm>
                  )}
                </div>
                <div className="row" style={{ marginTop: 14 }}>
                  <form action={recalcResults}>
                    <button className="btn text sm">Atualizar fotos no resultado</button>
                  </form>
                  <PhaseForm
                    phase="votacao"
                    className="btn text sm"
                    confirm="Reabrir a votação? O resultado guardado é descartado e recalculado quando você encerrar de novo."
                  >
                    Reabrir votação
                  </PhaseForm>
                </div>
              </>
            )}
          </section>

          <ScheduleCard phase={phase} schedule={schedule} />

          {tracking && participants.length > 0 && (
            <section className="section">
              <h2>Quem já {phase === "votacao" ? "votou" : "indicou"}</h2>
              <p className="help" style={{ marginBottom: 12 }}>
                Você vê só quem participou, nunca o que a pessoa escolheu.
              </p>
              <div className="progress" style={{ marginBottom: 12 }}>
                <div style={{ width: `${(doneCount / participants.length) * 100}%` }} />
              </div>
              <div className="list">
                {participants.map((p) => (
                  <div key={p.id} className="list-row">
                    <Avatar person={toRef(p)} size={32} />
                    <span className="grow">{p.name}</span>
                    {took(p) ? (
                      <span className="pill done">
                        <IconCheck size={14} /> {took(p)} {took(p) === 1 ? "categoria" : "categorias"}
                      </span>
                    ) : (
                      <span className="pill">Ainda não</span>
                    )}
                  </div>
                ))}
              </div>
              {missing.length > 0 && (
                <div className="card soft row" style={{ justifyContent: "space-between", marginTop: 14 }}>
                  <span className="small" style={{ flex: "1 1 260px" }}>
                    Faltam <strong>{missing.length}</strong>. Copie uma mensagem pronta com o link de cada um e cole no
                    grupo ou no privado.
                  </span>
                  <CopyButton text={reminder} label="Copiar lembrete" />
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* ================= Participantes ================= */}
      {tab === "participantes" && (
        <>
          <section>
            <h2>Adicionar pessoas</h2>
            <p className="help" style={{ marginBottom: 10 }}>
              Escreva um nome por linha. Cada pessoa ganha um link pessoal que já entra direto, sem senha.
            </p>
            <form action={addPeople} className="stack">
              <textarea name="names" rows={4} placeholder={"Lucas\nMariana\nPedro"} />
              <button className="btn">Adicionar</button>
            </form>
          </section>

          {participants.length > 0 && (
            <section className="section">
              <div className="row" style={{ justifyContent: "space-between" }}>
                <h2>Cadastrados ({participants.length})</h2>
                <CopyButton text={allLinks} label="Copiar todos os links" />
              </div>
              <p className="help" style={{ marginBottom: 12 }}>
                Mande o link de cada um no privado: quem tem o link entra como aquela pessoa. A foto aparece nas
                histórias e na TV; cada um pode colocar a própria, ou você coloca aqui.
              </p>
              <div className="list">
                {participants.map((p) => (
                  <div key={p.id} className="list-row person-row">
                    <Avatar person={toRef(p)} size={40} />
                    <span className="grow">
                      <strong>{p.name}</strong>
                      <div className="muted small meta">
                        Código <code>{p.code}</code>
                        {p.pin ? " · acesso criado" : " · ainda não entrou"}
                        {!p.photo && " · sem foto"}
                      </div>
                    </span>
                    <span className="row person-actions" style={{ gap: 6 }}>
                      <CopyButton text={linkOf(p)} label="Copiar link" />
                      <PhotoUpload action={uploadPhotoFor.bind(null, p.id)} label={p.photo ? "Trocar foto" : "Pôr foto"} />
                      {p.pin && (
                        <form action={resetPin}>
                          <input type="hidden" name="id" value={p.id} />
                          <ConfirmButton
                            className="btn secondary sm"
                            message={`Resetar o acesso de ${p.name}? No próximo acesso pelo link, a pessoa cadastra os 4 números do CPF de novo.`}
                          >
                            Resetar CPF
                          </ConfirmButton>
                        </form>
                      )}
                      <form action={deletePerson}>
                        <input type="hidden" name="id" value={p.id} />
                        <ConfirmButton
                          className="btn danger sm"
                          message={`Remover ${p.name}? As indicações e votos dessa pessoa serão apagados.`}
                        >
                          Remover
                        </ConfirmButton>
                      </form>
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* ================= Histórias ================= */}
      {tab === "historias" && (
        <>
          {mergeNotice}
          <h2>Histórias que vão pra votação</h2>
          <p className="help" style={{ marginBottom: 6 }}>
            {phase === "curadoria"
              ? "Indicações sem texto entraram no card com a história da mesma pessoa, e histórias iguais viraram uma só. Edite o que precisar e clique em Salvar em cada história. Toque numa categoria pra abrir."
              : "Pra editar, volte para a etapa de revisão na aba “O que fazer agora”."}
          </p>
          {cats.map((c) => (
            <details key={c.id} className="card">
              <summary>
                {c.name} <span className="muted small">· {finalists[c.id]?.length ?? 0} histórias</span>
              </summary>
              {!finalists[c.id]?.length && (
                <p className="muted small" style={{ marginTop: 10 }}>
                  Ninguém indicou. Essa categoria fica fora da votação.
                </p>
              )}
              {(finalists[c.id] ?? []).map((f) =>
                phase === "curadoria" ? (
                  <div key={f.id} className="sub-card">
                    <form action={editFinalist} className="stack">
                      <input type="hidden" name="cat" value={c.id} />
                      <input type="hidden" name="id" value={f.id} />
                      <div className="field-help" style={{ margin: 0 }}>
                        Quem participou
                      </div>
                      <PeoplePicker name="people" people={people} selected={f.people} />
                      <textarea name="story" defaultValue={f.story} rows={3} />
                      {(f.media ?? []).length > 0 && (
                        <>
                          <div className="field-help" style={{ margin: 0 }}>
                            Fotos e vídeos (desmarque pra tirar)
                          </div>
                          <div className="media-strip" style={{ marginTop: 0 }}>
                            {(f.media ?? []).map((m) => (
                              <label key={m.url} className="media-thumb">
                                {m.kind === "video" ? (
                                  <video src={`${m.url}#t=0.1`} muted preload="metadata" />
                                ) : (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img src={m.url} alt="" />
                                )}
                                <input
                                  type="checkbox"
                                  name="media"
                                  value={m.url}
                                  defaultChecked
                                  style={{ position: "absolute", top: 6, right: 6, width: 20, height: 20 }}
                                />
                              </label>
                            ))}
                          </div>
                        </>
                      )}
                      <div className="row">
                        <button className="btn sm">Salvar</button>
                      </div>
                    </form>
                    <form action={removeFinalist} style={{ marginTop: 8 }}>
                      <input type="hidden" name="cat" value={c.id} />
                      <input type="hidden" name="id" value={f.id} />
                      <ConfirmButton className="btn danger sm" message="Remover essa história da votação?">
                        Remover da votação
                      </ConfirmButton>
                    </form>
                  </div>
                ) : (
                  <div key={f.id} className="sub-card">
                    <div className="row" style={{ flexWrap: "nowrap" }}>
                      <AvatarStack people={refs(f.people)} size={32} />
                      <strong>{namesOf(refs(f.people))}</strong>
                    </div>
                    {f.story && <p className="story-text">{f.story}</p>}
                  </div>
                ),
              )}
              {phase === "curadoria" && (
                <form action={addFinalist} className="sub-card stack">
                  <strong>Adicionar uma história</strong>
                  <input type="hidden" name="cat" value={c.id} />
                  <PeoplePicker name="people" people={people} />
                  <textarea name="story" rows={2} placeholder="O que aconteceu" />
                  <div className="row">
                    <button className="btn secondary sm">Adicionar</button>
                  </div>
                </form>
              )}
            </details>
          ))}
        </>
      )}

      {/* ================= Categorias ================= */}
      {tab === "categorias" && (
        <>
          <h2>Categorias ({cats.length})</h2>
          <p className="help" style={{ marginBottom: 12 }}>
            {phase === "indicacoes"
              ? "Adicione as sugestões da galera ou remova as que não vão rolar."
              : "As categorias ficam travadas depois que as indicações fecham."}
          </p>
          {phase === "indicacoes" && (
            <form action={addCategory} className="card soft stack">
              <strong>Nova categoria</strong>
              <input type="text" name="name" placeholder="Nome (ex.: Rei do áudio de 5 minutos)" required />
              <input type="text" name="desc" placeholder="Explicação curta (opcional)" />
              <div className="row">
                <button className="btn">Adicionar categoria</button>
              </div>
            </form>
          )}
          <div className="list" style={{ marginTop: 12 }}>
            {cats.map((c, i) => (
              <div key={c.id} className="list-row">
                <span className="num">{i + 1}</span>
                <span className="grow">
                  <strong>{c.name}</strong>
                  {c.desc && <div className="muted small">{c.desc}</div>}
                </span>
                {phase === "indicacoes" && (
                  <form action={deleteCategory}>
                    <input type="hidden" name="id" value={c.id} />
                    <ConfirmButton className="btn danger sm" message={`Remover a categoria "${c.name}"?`}>
                      Remover
                    </ConfirmButton>
                  </form>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {/* ================= Avançado ================= */}
      {tab === "avancado" && (
        <>
          <StorageCard />
          <h2>Sons da cerimônia</h2>
          <p className="help" style={{ marginBottom: 12 }}>
            Todos os sons são gerados pelo navegador. Aqui você pode trocar alguns por um arquivo seu (OGG, MP3 ou WAV,
            até ~600 KB). Sem arquivo, toca o som padrão.
          </p>
          <div className="list" style={{ marginBottom: 32 }}>
            {Object.entries(CUSTOM_SOUNDS).map(([name, label]) => (
              <div key={name} className="list-row" style={{ flexWrap: "wrap" }}>
                <span className="grow">
                  <strong>{label}</strong>
                  <div className="muted small">
                    {uploaded.has(name)
                      ? "Usando o arquivo que você enviou"
                      : name in BUNDLED_SOUNDS
                        ? "Usando o som original do Minecraft (já vem no app)"
                        : "Usando o som padrão"}
                  </div>
                </span>
                <SoundUpload name={name} url={sounds[name]} upload={uploadSound} />
                {uploaded.has(name) && (
                  <form action={removeSound}>
                    <input type="hidden" name="name" value={name} />
                    <button className="btn danger sm">Remover</button>
                  </form>
                )}
              </div>
            ))}
          </div>
          <h2>Começar do zero</h2>
          <p className="help" style={{ marginBottom: 12 }}>
            Apaga todas as indicações, votos, o resultado guardado e as fotos e vídeos das histórias, e volta para a
            etapa 1. Participantes, fotos de perfil e categorias continuam. Útil depois de testar.
          </p>
          <form action={resetAll}>
            <ConfirmButton className="btn danger" message="Apagar TODAS as indicações, votos e resultados? Não tem volta.">
              Apagar indicações e votos
            </ConfirmButton>
          </form>
        </>
      )}
    </main>
  );
}
