import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from "crypto";
import { db } from "./store";
import { MAX_MEDIA, MAX_NAME, MAX_STORY } from "./constants";
import { DEFAULT_CATEGORIES } from "./defaults";
import { nominationKey, normalize } from "./keys";

export type Phase = "indicacoes" | "curadoria" | "votacao" | "encerrado" | "revelado";

export interface Category {
  id: string;
  name: string;
  desc: string;
}
export interface Participant {
  id: string;
  name: string;
  code: string;
  photo?: number; // version timestamp of the uploaded photo, if any
  // First 4 CPF digits, chosen on the first visit, so the person can log in with name + digits.
  // Only a salted scrypt hash is kept, never the digits.
  pin?: { salt: string; hash: string };
}
// Public view of a participant (never exposes the access code)
export interface PersonRef {
  id: string;
  name: string;
  photo?: number;
}
export interface Media {
  url: string;
  kind: "image" | "video";
}
export interface Nomination {
  people: string[];
  story: string;
  media?: Media[];
}
// catId -> nomination
export type NominationBallot = Record<string, Nomination>;
// catId -> finalist id
export type VoteBallot = Record<string, string>;
export interface Finalist {
  id: string;
  people: string[];
  story: string;
  media?: Media[];
}
// Optional deadlines set by the organizer (ms since epoch). When one passes, the app moves to the next
// stage by itself (see autoAdvance); the organizer can still move stages by hand at any time.
export interface Schedule {
  indicacoesAte?: number; // nominations close → stories are built for review
  votacaoAbre?: number; // voting opens
  votacaoAte?: number; // voting closes → results are frozen
}
export interface Settings {
  phase: Phase;
  schedule?: Schedule;
}

export const PHASE_LABEL: Record<Phase, string> = {
  indicacoes: "Indicações abertas",
  curadoria: "Revisando indicados",
  votacao: "Votação aberta",
  encerrado: "Votação encerrada",
  revelado: "Resultados revelados",
};

export { MAX_MEDIA, MAX_PEOPLE_PER_NOMINATION, MAX_STORY } from "./constants";

const K = {
  settings: "settings",
  categories: "categories",
  participants: "participants",
  photos: "photos",
  version: "version",
  pinTries: "pinTries",
  sounds: "sounds",
  nominations: "nominations",
  votes: "votes",
  finalists: "finalists",
  results: "results",
  voteTimes: "voteTimes",
};

/* ---------- settings ---------- */

/* ---------- live updates ---------- */

// A number that changes whenever something people can see changes (stories, people, stages…).
// Open pages poll it cheaply and only re-render when it moved. Votes don't touch it: they're secret.
export async function getVersion() {
  return (await db().get<{ v: number }>(K.version))?.v ?? 0;
}
export async function bumpVersion() {
  await db().set(K.version, { v: Date.now() });
}

export async function getSettings(): Promise<Settings> {
  return autoAdvance({ phase: "indicacoes", ...(await db().get<Settings>(K.settings)) });
}
export async function updateSettings(patch: Partial<Settings>) {
  await db().set(K.settings, { ...(await getSettings()), ...patch });
  await bumpVersion();
}

// Applies any deadline that has passed. Runs on every settings read, so it fires the first time anyone
// (a participant's page polling, the organizer, the TV) touches the app after the time. Each deadline is
// consumed when it fires, so going back to a stage by hand doesn't re-close it.
async function autoAdvance(s: Settings): Promise<Settings> {
  const sch = { ...s.schedule };
  const now = Date.now();
  let phase = s.phase;
  let freeze = false;
  if (phase === "indicacoes" && sch.indicacoesAte && now >= sch.indicacoesAte) {
    const [cats, people, noms] = await Promise.all([getCategories(), getParticipants(), getAllNominations()]);
    await saveFinalists(computeFinalists(cats, people, noms));
    phase = "curadoria";
    delete sch.indicacoesAte;
  }
  if (phase === "curadoria" && sch.votacaoAbre && now >= sch.votacaoAbre) {
    await clearResults();
    phase = "votacao";
    delete sch.votacaoAbre;
  }
  if (phase === "votacao" && sch.votacaoAte && now >= sch.votacaoAte) {
    phase = "encerrado";
    freeze = true;
    delete sch.votacaoAte;
  }
  if (phase === s.phase && Object.keys(sch).length === Object.keys(s.schedule ?? {}).length) return s;
  const next = { ...s, phase, schedule: sch };
  await db().set(K.settings, next);
  if (freeze) await freezeResults();
  await bumpVersion();
  return next;
}

/* ---------- categories ---------- */

export async function getCategories(): Promise<Category[]> {
  return (await db().get<Category[]>(K.categories)) ?? DEFAULT_CATEGORIES;
}
export async function saveCategories(cats: Category[]) {
  await db().set(K.categories, cats);
  await bumpVersion();
}

/* ---------- participants & photos ---------- */

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export async function getParticipants(): Promise<Participant[]> {
  const all = Object.values(await db().hgetall<Participant>(K.participants));
  return all.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

export const toRef = ({ id, name, photo }: Participant): PersonRef => ({ id, name, photo });

export async function getPeopleRefs() {
  return (await getParticipants()).map(toRef);
}

/* ---------- login with name + first 4 CPF digits ---------- */

export const isPin = (s: string) => /^\d{4}$/.test(s);
const hashPin = (pin: string, salt: string) => scryptSync(pin, salt, 32).toString("hex");
const foldName = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

export async function setPin(participantId: string, pin: string | null) {
  const p = await db().hget<Participant>(K.participants, participantId);
  if (!p) return;
  const next: Participant = { ...p };
  if (pin) {
    const salt = randomBytes(16).toString("hex");
    next.pin = { salt, hash: hashPin(pin, salt) };
  } else delete next.pin;
  await db().hset(K.participants, participantId, next);
  await db().hdel(K.pinTries, participantId);
}

const MAX_TRIES = 5;
const LOCK_MS = 15 * 60 * 1000;

/**
 * Checks name + digits. Five wrong tries lock that person for 15 minutes, since 4 digits are easy to guess.
 * Returns the participant, or an error message.
 */
export async function loginWithPin(name: string, pin: string): Promise<Participant | { error: string }> {
  const wrong = { error: "Nome ou números não conferem." };
  const p = (await getParticipants()).find((x) => foldName(x.name) === foldName(name));
  if (!p) return wrong;
  if (!p.pin) return { error: "Você ainda não criou seu acesso. Entra pelo link que o organizador mandou." };
  const tries = (await db().hget<{ n: number; until?: number }>(K.pinTries, p.id)) ?? { n: 0 };
  if (tries.until && tries.until > Date.now())
    return { error: "Muitas tentativas erradas. Espera 15 minutos ou pede ajuda ao organizador." };
  const ok =
    isPin(pin) && timingSafeEqual(Buffer.from(hashPin(pin, p.pin.salt), "hex"), Buffer.from(p.pin.hash, "hex"));
  if (ok) {
    await db().hdel(K.pinTries, p.id);
    return p;
  }
  const n = (tries.until ? 0 : tries.n) + 1;
  await db().hset(K.pinTries, p.id, n >= MAX_TRIES ? { n, until: Date.now() + LOCK_MS } : { n });
  return wrong;
}

export async function findParticipantByCode(code: string) {
  const c = code.trim().toUpperCase();
  if (!c) return null;
  return (await getParticipants()).find((p) => p.code === c) ?? null;
}

export async function addParticipants(names: string[]) {
  const existing = await getParticipants();
  const codes = new Set(existing.map((p) => p.code));
  const taken = new Set(existing.map((p) => p.name.toLowerCase()));
  for (const name of names) {
    if (taken.has(name.toLowerCase())) continue;
    let code: string;
    do {
      code = Array.from(randomBytes(6), (b) => CODE_CHARS[b % CODE_CHARS.length]).join("");
    } while (codes.has(code));
    codes.add(code);
    taken.add(name.toLowerCase());
    const p: Participant = { id: randomUUID().slice(0, 8), name, code };
    await db().hset(K.participants, p.id, p);
  }
  await bumpVersion();
}

export async function removeParticipant(id: string) {
  await Promise.all([
    db().hdel(K.participants, id),
    db().hdel(K.photos, id),
    db().hdel(K.pinTries, id),
    db().hdel(K.nominations, id),
    db().hdel(K.votes, id),
    db().hdel(K.voteTimes, id),
  ]);
  await bumpVersion();
}

/** Renames a participant; returns an error message, or null when it worked. */
export async function renameParticipant(participantId: string, raw: string) {
  const name = raw.replace(/\s+/g, " ").trim().slice(0, MAX_NAME);
  if (!name) return "Escreve um nome.";
  const all = await getParticipants();
  const me = all.find((p) => p.id === participantId);
  if (!me) return "Participante não encontrado.";
  if (all.some((p) => p.id !== participantId && p.name.toLowerCase() === name.toLowerCase()))
    return "Já tem alguém com esse nome.";
  await db().hset(K.participants, participantId, { ...me, name });
  await bumpVersion();
  return null;
}

export async function setPhoto(participantId: string, dataUrl: string) {
  const p = await db().hget<Participant>(K.participants, participantId);
  if (!p) return;
  await db().hset(K.photos, participantId, { data: dataUrl });
  await db().hset(K.participants, participantId, { ...p, photo: Date.now() });
  await bumpVersion();
}

export const isValidPhoto = (dataUrl: string) =>
  dataUrl.length < 500_000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(dataUrl);

export async function getPhoto(participantId: string) {
  return (await db().hget<{ data: string }>(K.photos, participantId))?.data ?? null;
}

/* ---------- custom ceremony sounds (uploaded by the organizer) ---------- */

// Sounds the organizer can replace with their own file; anything else keeps the synthesized version.
export const CUSTOM_SOUNDS = {
  porco: "Porco morrendo (Suíno de ferro)",
} as const;
export type CustomSoundName = keyof typeof CUSTOM_SOUNDS;

export const isValidSound = (dataUrl: string) =>
  dataUrl.length < 900_000 && /^data:audio\/[\w.+-]+;base64,[A-Za-z0-9+/=]+$/.test(dataUrl);

export async function setCustomSound(name: CustomSoundName, dataUrl: string | null) {
  if (dataUrl) await db().hset(K.sounds, name, { data: dataUrl, v: Date.now() });
  else await db().hdel(K.sounds, name);
}
export async function getCustomSound(name: string) {
  return (await db().hget<{ data: string; v: number }>(K.sounds, name))?.data ?? null;
}
// Files shipped with the app (public/sons) used when the organizer hasn't uploaded their own.
export const BUNDLED_SOUNDS: Partial<Record<CustomSoundName, string>> = {
  porco: "/sons/porco.ogg", // Minecraft pig death, from the organizer's own game files
};

/** name → URL to fetch it: the organizer's upload if there is one, otherwise the bundled file. */
export async function customSoundUrls(): Promise<Record<string, string>> {
  const all = await db().hgetall<{ v: number }>(K.sounds);
  return {
    ...BUNDLED_SOUNDS,
    ...Object.fromEntries(Object.entries(all).map(([name, x]) => [name, `/som/${name}?v=${x.v}`])),
  };
}

/** Which sounds were uploaded by the organizer (as opposed to bundled or synthesized). */
export async function uploadedSounds() {
  return new Set(Object.keys(await db().hgetall(K.sounds)));
}

/* ---------- nominations & votes ---------- */

export async function getAllNominations() {
  return db().hgetall<NominationBallot>(K.nominations);
}
export async function getMyNominations(participantId: string) {
  return (await db().hget<NominationBallot>(K.nominations, participantId)) ?? {};
}
export async function setMyNomination(participantId: string, catId: string, nom: Nomination | null) {
  const ballot = await getMyNominations(participantId);
  if (nom) ballot[catId] = nom;
  else delete ballot[catId];
  await db().hset(K.nominations, participantId, ballot);
  await bumpVersion();
}
export async function getAllVotes() {
  return db().hgetall<VoteBallot>(K.votes);
}
export async function saveVotes(participantId: string, ballot: VoteBallot) {
  await db().hset(K.votes, participantId, ballot);
}
export async function setMyVote(participantId: string, catId: string, finalistId: string | null) {
  const ballot = (await db().hget<VoteBallot>(K.votes, participantId)) ?? {};
  if (finalistId) ballot[catId] = finalistId;
  else delete ballot[catId];
  await saveVotes(participantId, ballot);
  // When each person last touched their ballot, for the "mais enrolado" stat.
  await db().hset(K.voteTimes, participantId, { at: Date.now() });
}

/** Every media URL still in use anywhere (nominations, finalists, saved results). */
export async function referencedMediaUrls() {
  const [noms, finalists, results] = await Promise.all([getAllNominations(), getFinalists(), getResults()]);
  const urls = new Set<string>();
  for (const ballot of Object.values(noms)) for (const n of Object.values(ballot)) n.media?.forEach((m) => urls.add(m.url));
  for (const fs of Object.values(finalists)) for (const f of fs) f.media?.forEach((m) => urls.add(m.url));
  for (const r of results?.categories ?? []) for (const e of r.ranking) e.media.forEach((m) => urls.add(m.url));
  return urls;
}

export async function resetEverything() {
  await db().del(K.nominations, K.votes, K.finalists, K.results, K.voteTimes);
  await updateSettings({ phase: "indicacoes" });
}

/* ---------- finalists ---------- */

export async function getFinalists(): Promise<Record<string, Finalist[]>> {
  return (await db().get<Record<string, Finalist[]>>(K.finalists)) ?? {};
}
export async function saveFinalists(f: Record<string, Finalist[]>) {
  await db().set(K.finalists, f);
  await bumpVersion();
}

export const cleanStory = (s: string, max = MAX_STORY) => s.replace(/\r\n/g, "\n").trim().slice(0, max);

// Only accept media we uploaded ourselves: Vercel Blob in production, /api/media in dev.
export function cleanMedia(input: unknown): Media[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter(
      (m): m is Media =>
        !!m &&
        (m.kind === "image" || m.kind === "video") &&
        typeof m.url === "string" &&
        (/^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\/[^\s"'<>]+$/i.test(m.url) ||
          /^\/api\/media\/[\w.-]+$/.test(m.url)),
    )
    .map(({ url, kind }) => ({ url, kind }))
    .slice(0, MAX_MEDIA);
}

const mergeMedia = (a: Media[] = [], b: Media[] = []) => [...a, ...b.filter((m) => !a.some((x) => x.url === m.url))];

export { nominationKey };

// Distinct stories already nominated in a category, optionally skipping one participant's.
// Never says who wrote them.
export function storiesIn(
  catId: string,
  people: Participant[],
  nominations: Record<string, NominationBallot>,
  exclude?: string,
) {
  const valid = new Set(people.map((p) => p.id));
  const out = new Map<string, { key: string; people: string[]; story: string; media: Media[]; n: number }>();
  for (const [pid, ballot] of Object.entries(nominations)) {
    const nom = ballot[catId];
    if (!nom || pid === exclude) continue;
    const ids = [...new Set(nom.people)].filter((id) => valid.has(id)).sort();
    if (!ids.length) continue;
    const story = cleanStory(nom.story);
    const key = nominationKey(ids, story);
    const media = cleanMedia(nom.media);
    const t = out.get(key);
    if (t) {
      t.n++;
      t.media = mergeMedia(t.media, media).slice(0, MAX_MEDIA);
    } else out.set(key, { key, people: ids, story, media, n: 1 });
  }
  return [...out.values()].sort((a, b) => b.n - a.n);
}

/**
 * The "same people" rule for one category's options: the same people with the same story are one option;
 * an entry with no text joins that person's first (most nominated) story, bringing its media along;
 * different stories about the same people stay separate options. Order is preserved.
 * Returns the options that remain and, for each absorbed one, the option it went into.
 */
function collapseSamePeople<T extends { people: string[]; story: string; media?: Media[] }>(items: T[]) {
  const into = new Map<T, T>();
  const byText = new Map<string, T>();
  const firstStory = new Map<string, T>();
  const firstBlank = new Map<string, T>();
  const who = (it: T) => [...it.people].sort().join(",");
  for (const it of items) {
    if (!it.story.trim()) continue;
    const key = `${who(it)}|${normalize(it.story)}`;
    const same = byText.get(key);
    if (same) into.set(it, same);
    else {
      byText.set(key, it);
      if (!firstStory.has(who(it))) firstStory.set(who(it), it);
    }
  }
  for (const it of items) {
    if (it.story.trim()) continue;
    const target = firstStory.get(who(it)) ?? firstBlank.get(who(it));
    if (target) into.set(it, target);
    else firstBlank.set(who(it), it);
  }
  return { kept: items.filter((it) => !into.has(it)), into };
}

/** How many options in a saved voting list would be absorbed by the "same people" rule. */
export function mergeableCount(finalists: Record<string, Finalist[]>) {
  return Object.values(finalists).reduce((n, list) => n + collapseSamePeople(list).into.size, 0);
}

/**
 * Applies the "same people" rule to a voting list built before it existed, without losing votes:
 * absorbed options hand their media to the option they join, and their votes move there too.
 */
export async function mergeSamePeopleFinalists() {
  const [finalists, votes, results] = await Promise.all([getFinalists(), getAllVotes(), getResults()]);
  const moveTo = new Map<string, string>(); // "cat|absorbedId" → keptId
  const next: Record<string, Finalist[]> = {};
  for (const [cat, list] of Object.entries(finalists)) {
    const copies = list.map((f) => ({ ...f, media: [...(f.media ?? [])] }));
    const { kept, into } = collapseSamePeople(copies);
    for (const [from, to] of into) {
      to.media = mergeMedia(to.media, from.media);
      moveTo.set(`${cat}|${from.id}`, to.id);
    }
    next[cat] = kept;
  }
  if (!moveTo.size) return { merged: 0, votesMoved: 0 };
  await saveFinalists(next);
  let votesMoved = 0;
  for (const [voter, ballot] of Object.entries(votes)) {
    const moved = Object.fromEntries(Object.entries(ballot).map(([cat, id]) => [cat, moveTo.get(`${cat}|${id}`) ?? id]));
    const changed = Object.keys(ballot).filter((cat) => moved[cat] !== ballot[cat]).length;
    if (changed) {
      votesMoved += changed;
      await saveVotes(voter, moved);
    }
  }
  if (results) await freezeResults(); // voting already closed: recount with the merged list
  return { merged: moveTo.size, votesMoved };
}

// Finalist ids are random so the page source never reveals who nominated what.
export function computeFinalists(
  cats: Category[],
  people: Participant[],
  nominations: Record<string, NominationBallot>,
): Record<string, Finalist[]> {
  return Object.fromEntries(
    cats.map((cat) => [
      cat.id,
      (() => {
        const stories = storiesIn(cat.id, people, nominations).map((x) => ({ ...x, media: [...x.media] }));
        const { kept, into } = collapseSamePeople(stories);
        for (const [from, to] of into) {
          to.media = mergeMedia(to.media, from.media);
          to.n += from.n;
        }
        return kept
          .sort((a, b) => b.n - a.n)
          .map((x) => ({ id: randomUUID().slice(0, 8), people: x.people, story: x.story, media: x.media }));
      })(),
    ]),
  );
}

/* ---------- results ---------- */

export interface ResultEntry {
  id: string;
  people: PersonRef[];
  story: string;
  media: Media[];
  votes: number;
}
export interface CategoryResult {
  category: Category;
  ranking: ResultEntry[];
  winners: ResultEntry[];
  totalVotes: number;
}
export interface ResultsSnapshot {
  savedAt: number;
  categories: CategoryResult[];
  stats?: SeasonStats;
}

export async function computeResults(): Promise<CategoryResult[]> {
  const [cats, finalists, votes, people] = await Promise.all([
    getCategories(),
    getFinalists(),
    getAllVotes(),
    getPeopleRefs(),
  ]);
  const byId = new Map(people.map((p) => [p.id, p]));
  return cats
    .filter((c) => finalists[c.id]?.length)
    .map((category) => {
      const counts = new Map(finalists[category.id].map((f) => [f.id, 0]));
      for (const ballot of Object.values(votes)) {
        const v = ballot[category.id];
        if (v && counts.has(v)) counts.set(v, counts.get(v)! + 1);
      }
      const ranking = finalists[category.id]
        .map((f) => ({
          id: f.id,
          people: f.people.map((id) => byId.get(id)).filter((p): p is PersonRef => !!p),
          story: f.story,
          media: f.media ?? [],
          votes: counts.get(f.id)!,
        }))
        .sort((a, b) => b.votes - a.votes);
      const top = ranking[0]?.votes ?? 0;
      return {
        category,
        ranking,
        winners: top > 0 ? ranking.filter((r) => r.votes === top) : [],
        totalVotes: ranking.reduce((s, r) => s + r.votes, 0),
      };
    });
}

// Results are frozen when voting closes, so the ceremony shows exactly what was saved.
export async function freezeResults() {
  const categories = await computeResults();
  const [participants, nominations, votes, times] = await Promise.all([
    getParticipants(),
    getAllNominations(),
    getAllVotes(),
    db().hgetall<{ at: number }>(K.voteTimes),
  ]);
  const stats = computeStats(categories, participants, nominations, votes, times);
  const snap: ResultsSnapshot = { savedAt: Date.now(), categories, stats };
  await db().set(K.results, snap);
  return snap;
}
export async function getResults() {
  return db().get<ResultsSnapshot>(K.results);
}
export async function clearResults() {
  await db().del(K.results);
}

/* ---------- season stats (shown at the end of the ceremony) ---------- */

export interface PersonCount {
  person: PersonRef;
  count: number;
}
export interface StoryStat {
  category: string;
  people: PersonRef[];
  story: string;
  n: number;
}
export interface SeasonStats {
  totals: { stories: number; media: number; votes: number; categories: number; participants: number };
  mostCited: PersonCount[];
  trophies: PersonCount[];
  diCaprio: PersonCount[];
  duo: { people: PersonRef[]; count: number } | null;
  votesTotal: PersonCount[];
  ghosts: PersonRef[];
  mostSupported: StoryStat | null;
  longest: StoryStat | null;
  unanimity: { category: string; people: PersonRef[]; pct: number } | null;
  closest: { category: string; first: PersonRef[]; second: PersonRef[]; margin: number } | null;
  mostDisputed: { category: string; stories: number } | null;
  selfVotes: PersonCount[];
  selfNominators: PersonCount[];
  lastVoter: { person: PersonRef; at: number } | null;
}

const topCounts = (counts: Map<string, number>, byId: Map<string, PersonRef>, n: number): PersonCount[] =>
  [...counts.entries()]
    .filter(([id, c]) => c > 0 && byId.has(id))
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([id, count]) => ({ person: byId.get(id)!, count }));

const bump = (m: Map<string, number>, k: string, by = 1) => m.set(k, (m.get(k) ?? 0) + by);

// Never says who nominated or voted for whom; the only names revealed are people who picked themselves.
export function computeStats(
  results: CategoryResult[],
  participants: Participant[],
  nominations: Record<string, NominationBallot>,
  votes: Record<string, VoteBallot>,
  voteTimes: Record<string, { at: number }>,
): SeasonStats {
  const people = participants.map(toRef);
  const byId = new Map(people.map((p) => [p.id, p]));
  const entries = results.flatMap((r) => r.ranking.map((e) => ({ r, e })));

  const cited = new Map<string, number>();
  const pairs = new Map<string, number>();
  const received = new Map<string, number>();
  const catsIn = new Map<string, Set<string>>();
  for (const { r, e } of entries) {
    const ids = e.people.map((p) => p.id).sort();
    for (const id of ids) {
      bump(cited, id);
      bump(received, id, e.votes);
      if (!catsIn.has(id)) catsIn.set(id, new Set());
      catsIn.get(id)!.add(r.category.id);
    }
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) bump(pairs, `${ids[i]}|${ids[j]}`);
  }

  const wins = new Map<string, number>();
  for (const r of results) for (const w of r.winners) for (const p of w.people) bump(wins, p.id);

  const diCaprio = new Map<string, number>();
  for (const [id, set] of catsIn) if (!wins.get(id)) diCaprio.set(id, set.size);

  const bestPair = [...pairs.entries()].sort((a, b) => b[1] - a[1])[0];
  const duo = bestPair
    ? { people: bestPair[0].split("|").map((id) => byId.get(id)!).filter(Boolean), count: bestPair[1] }
    : null;

  let mostSupported: StoryStat | null = null;
  for (const r of results) {
    const top = storiesIn(r.category.id, participants, nominations)[0];
    if (top && top.n >= 2 && (!mostSupported || top.n > mostSupported.n))
      mostSupported = {
        category: r.category.name,
        people: top.people.map((id) => byId.get(id)!).filter(Boolean),
        story: top.story,
        n: top.n,
      };
  }

  const long = entries.filter(({ e }) => e.story).sort((a, b) => b.e.story.length - a.e.story.length)[0];
  const longest = long
    ? { category: long.r.category.name, people: long.e.people, story: long.e.story, n: long.e.story.length }
    : null;

  const decided = results.filter((r) => r.totalVotes > 0);
  const una = decided
    .filter((r) => r.winners.length === 1)
    .map((r) => ({ r, pct: r.winners[0].votes / r.totalVotes }))
    .sort((a, b) => b.pct - a.pct)[0];
  const close = decided
    .filter((r) => r.ranking.length >= 2)
    .map((r) => ({ r, margin: r.ranking[0].votes - r.ranking[1].votes }))
    .sort((a, b) => a.margin - b.margin || b.r.totalVotes - a.r.totalVotes)[0];
  const disputed = [...results].sort((a, b) => b.ranking.length - a.ranking.length)[0];

  // Who voted for / nominated themselves, and how many times (not in which category).
  const storyPeople = new Map<string, string[]>();
  for (const { r, e } of entries) storyPeople.set(`${r.category.id}|${e.id}`, e.people.map((p) => p.id));
  const selfVotes = new Map<string, number>();
  for (const [voter, ballot] of Object.entries(votes))
    for (const [cat, id] of Object.entries(ballot)) if (storyPeople.get(`${cat}|${id}`)?.includes(voter)) bump(selfVotes, voter);
  const selfNominations = new Map<string, number>();
  for (const [who, ballot] of Object.entries(nominations))
    for (const n of Object.values(ballot)) if (n.people.includes(who)) bump(selfNominations, who);

  const last = Object.entries(voteTimes)
    .filter(([id]) => byId.has(id) && Object.keys(votes[id] ?? {}).length)
    .sort((a, b) => b[1].at - a[1].at)[0];

  return {
    totals: {
      stories: entries.length,
      media: entries.reduce((n, { e }) => n + e.media.length, 0),
      votes: results.reduce((n, r) => n + r.totalVotes, 0),
      categories: results.length,
      participants: people.length,
    },
    mostCited: topCounts(cited, byId, 3),
    trophies: topCounts(wins, byId, 3),
    diCaprio: topCounts(diCaprio, byId, 3),
    duo: duo && duo.people.length === 2 ? duo : null,
    votesTotal: topCounts(received, byId, 5),
    ghosts: people.filter((p) => !cited.has(p.id)),
    mostSupported,
    longest,
    unanimity: una ? { category: una.r.category.name, people: una.r.winners[0].people, pct: una.pct } : null,
    closest: close
      ? {
          category: close.r.category.name,
          first: close.r.ranking[0].people,
          second: close.r.ranking[1].people,
          margin: close.margin,
        }
      : null,
    mostDisputed: disputed ? { category: disputed.category.name, stories: disputed.ranking.length } : null,
    selfVotes: topCounts(selfVotes, byId, 50),
    selfNominators: topCounts(selfNominations, byId, 50),
    lastVoter: last ? { person: byId.get(last[0])!, at: last[1].at } : null,
  };
}
