"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_COOKIE, COOKIE_OPTS, adminToken, checkAdminPassword, isAdmin } from "@/lib/auth";
import {
  MAX_PEOPLE_PER_NOMINATION,
  type Phase,
  addParticipants,
  cleanMedia,
  cleanStory,
  clearResults,
  computeFinalists,
  freezeResults,
  getAllNominations,
  getCategories,
  getFinalists,
  getParticipants,
  getSettings,
  type CustomSoundName,
  CUSTOM_SOUNDS,
  isValidPhoto,
  isValidSound,
  setCustomSound,
  removeParticipant,
  resetEverything,
  saveCategories,
  saveFinalists,
  setPhoto,
  setPin,
  updateSettings,
} from "@/lib/data";

async function guard() {
  if (!(await isAdmin())) redirect("/admin");
}

function done() {
  revalidatePath("/admin");
}

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function adminLogin(_: string | null, fd: FormData) {
  const password = str(fd, "password");
  if (!checkAdminPassword(password)) return "Senha errada.";
  (await cookies()).set(ADMIN_COOKIE, adminToken(password)!, COOKIE_OPTS);
  redirect("/admin");
}

export async function adminLogout() {
  (await cookies()).delete(ADMIN_COOKIE);
  redirect("/");
}

/* ---------- phases ---------- */

export async function setPhase(fd: FormData) {
  await guard();
  const phase = str(fd, "phase") as Phase;
  const settings = await getSettings();
  const current = settings.phase;
  // Moving by hand drops deadlines that already passed, so they can't instantly undo the move.
  const now = Date.now();
  const schedule = Object.fromEntries(Object.entries(settings.schedule ?? {}).filter(([, at]) => at && at > now));
  // Freeze the tally the moment voting closes; reopening voting throws it away.
  if (phase === "encerrado" && current === "votacao") await freezeResults();
  if (phase === "votacao" || phase === "curadoria" || phase === "indicacoes") await clearResults();
  await updateSettings({ phase, schedule });
  done();
}

/** Deadlines come from the browser as ms since epoch (converted from the organizer's local time). */
export async function setSchedule(fd: FormData) {
  await guard();
  const at = (k: string) => {
    const n = Number(str(fd, k));
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };
  const schedule = { indicacoesAte: at("indicacoesAte"), votacaoAbre: at("votacaoAbre"), votacaoAte: at("votacaoAte") };
  await updateSettings({ schedule: Object.fromEntries(Object.entries(schedule).filter(([, v]) => v)) });
  done();
}

export async function generateFinalists() {
  await guard();
  const [cats, people, noms] = await Promise.all([getCategories(), getParticipants(), getAllNominations()]);
  await saveFinalists(computeFinalists(cats, people, noms));
  await updateSettings({ phase: "curadoria" });
  done();
}

async function pickedPeople(fd: FormData) {
  const valid = new Set((await getParticipants()).map((p) => p.id));
  return [...new Set(fd.getAll("people").map(String))]
    .filter((id) => valid.has(id))
    .slice(0, MAX_PEOPLE_PER_NOMINATION)
    .sort();
}

export async function removeFinalist(fd: FormData) {
  await guard();
  const cat = str(fd, "cat");
  const f = await getFinalists();
  f[cat] = (f[cat] ?? []).filter((x) => x.id !== str(fd, "id"));
  await saveFinalists(f);
  done();
}

export async function addFinalist(fd: FormData) {
  await guard();
  const cat = str(fd, "cat");
  const people = await pickedPeople(fd);
  if (!people.length) return;
  const f = await getFinalists();
  f[cat] = [...(f[cat] ?? []), { id: crypto.randomUUID().slice(0, 8), people, story: cleanStory(str(fd, "story")) }];
  await saveFinalists(f);
  done();
}

// Media is kept as checkboxes ("url|kind"); unchecking one removes it from the story.
const keptMedia = (fd: FormData) =>
  cleanMedia(
    fd.getAll("media").map((v) => {
      const [kind, ...url] = String(v).split("|");
      return { kind, url: url.join("|") };
    }),
  );

export async function editFinalist(fd: FormData) {
  await guard();
  const cat = str(fd, "cat");
  const people = await pickedPeople(fd);
  if (!people.length) return;
  const f = await getFinalists();
  f[cat] = (f[cat] ?? []).map((x) =>
    x.id === str(fd, "id") ? { ...x, people, story: cleanStory(str(fd, "story")), media: keptMedia(fd) } : x,
  );
  await saveFinalists(f);
  done();
}

export async function recalcResults() {
  await guard();
  await freezeResults();
  done();
}

/* ---------- participants ---------- */

export async function addPeople(fd: FormData) {
  await guard();
  const names = str(fd, "names")
    .split(/[\n,;]+/)
    .map((n) => n.trim())
    .filter(Boolean);
  await addParticipants(names);
  done();
}

export async function uploadPhotoFor(id: string, dataUrl: string) {
  await guard();
  if (!isValidPhoto(dataUrl)) return;
  await setPhoto(id, dataUrl);
  done();
}

export async function resetPin(fd: FormData) {
  await guard();
  await setPin(str(fd, "id"), null);
  done();
}

export async function deletePerson(fd: FormData) {
  await guard();
  await removeParticipant(str(fd, "id"));
  done();
}

/* ---------- categories ---------- */

export async function addCategory(fd: FormData) {
  await guard();
  const name = str(fd, "name");
  if (!name) return;
  const cats = await getCategories();
  cats.push({
    id: `c${crypto.randomUUID().slice(0, 6)}`,
    name,
    desc: str(fd, "desc"),
  });
  await saveCategories(cats);
  done();
}

export async function deleteCategory(fd: FormData) {
  await guard();
  await saveCategories((await getCategories()).filter((c) => c.id !== str(fd, "id")));
  done();
}

/* ---------- media storage ---------- */

export async function cleanUnusedMedia() {
  await guard();
  const { deleteUnusedMedia } = await import("@/lib/blob");
  const { referencedMediaUrls } = await import("@/lib/data");
  await deleteUnusedMedia(await referencedMediaUrls());
  done();
}

/* ---------- custom sounds ---------- */

export async function uploadSound(name: string, dataUrl: string) {
  await guard();
  if (!(name in CUSTOM_SOUNDS) || !isValidSound(dataUrl)) return "Arquivo inválido ou grande demais (máx. ~600 KB).";
  await setCustomSound(name as CustomSoundName, dataUrl);
  done();
  return null;
}

export async function removeSound(fd: FormData) {
  await guard();
  const name = str(fd, "name");
  if (name in CUSTOM_SOUNDS) await setCustomSound(name as CustomSoundName, null);
  done();
}

/* ---------- danger ---------- */

export async function resetAll() {
  await guard();
  await resetEverything();
  // The stories are gone, so their photos and videos are too (frees the 1 GB Blob).
  const { deleteUnusedMedia } = await import("@/lib/blob");
  const { referencedMediaUrls } = await import("@/lib/data");
  await deleteUnusedMedia(await referencedMediaUrls());
  done();
}
