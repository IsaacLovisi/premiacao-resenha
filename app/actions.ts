"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_OPTS, VOTER_COOKIE, currentParticipant } from "@/lib/auth";
import {
  MAX_PEOPLE_PER_NOMINATION,
  type Media,
  type Nomination,
  cleanMedia,
  cleanStory,
  findParticipantByCode,
  getAllNominations,
  getCategories,
  getFinalists,
  getParticipants,
  getSettings,
  isPin,
  isValidPhoto,
  loginWithPin,
  setPin,
  renameParticipant,
  setMyNomination,
  setMyVote,
  setPhoto,
  storiesIn,
} from "@/lib/data";

export type FormMsg = { ok?: string; error?: string } | null;
export type ActionResult = { ok: true; nomination?: Nomination | null } | { ok: false; error: string };

export async function login(_: FormMsg, fd: FormData): Promise<FormMsg> {
  const p = await findParticipantByCode(String(fd.get("code") ?? ""));
  if (!p) return { error: "Código não encontrado. Confere com o organizador." };
  (await cookies()).set(VOTER_COOKIE, p.code, COOKIE_OPTS);
  redirect("/votar");
}

export async function loginPin(_: FormMsg, fd: FormData): Promise<FormMsg> {
  const r = await loginWithPin(String(fd.get("name") ?? ""), String(fd.get("pin") ?? "").trim());
  if ("error" in r) return { error: r.error };
  (await cookies()).set(VOTER_COOKIE, r.code, COOKIE_OPTS);
  redirect("/votar");
}

/** First visit: the person links the first 4 digits of their CPF to their account. */
export async function savePin(_: FormMsg, fd: FormData): Promise<FormMsg> {
  const me = await currentParticipant();
  if (!me) return { error: "Sessão expirada, entra de novo com seu link." };
  const pin = String(fd.get("pin") ?? "").trim();
  if (!isPin(pin)) return { error: "Digita só os 4 primeiros números do CPF." };
  if (pin !== String(fd.get("confirm") ?? "").trim()) return { error: "Os dois campos não estão iguais." };
  await setPin(me.id, pin);
  revalidatePath("/votar", "layout");
  return { ok: "Pronto!" };
}

export async function logout() {
  (await cookies()).delete(VOTER_COOKIE);
  redirect("/");
}

export async function renameMe(name: string): Promise<string | null> {
  const me = await currentParticipant();
  if (!me) return "Sessão expirada, entra de novo com seu link.";
  const error = await renameParticipant(me.id, name);
  if (!error) revalidatePath("/votar", "layout");
  return error;
}

export async function uploadMyPhoto(dataUrl: string) {
  const me = await currentParticipant();
  if (!me || !isValidPhoto(dataUrl)) return;
  await setPhoto(me.id, dataUrl);
  revalidatePath("/votar", "layout");
}

async function nominatingAs(cat: string) {
  const me = await currentParticipant();
  if (!me) return { error: "Sessão expirada, entra de novo com seu link." };
  if ((await getSettings()).phase !== "indicacoes") return { error: "As indicações já foram encerradas." };
  if (!(await getCategories()).some((c) => c.id === cat)) return { error: "Essa categoria não existe mais." };
  return { me };
}

export async function nominate(
  cat: string,
  input: { people: string[]; story: string; media: Media[] },
): Promise<ActionResult> {
  const r = await nominatingAs(cat);
  if (!r.me) return { ok: false, error: r.error };
  const valid = new Set((await getParticipants()).map((p) => p.id));
  const people = [...new Set(input.people)].filter((id) => valid.has(id)).slice(0, MAX_PEOPLE_PER_NOMINATION);
  if (!people.length) return { ok: false, error: "Escolhe pelo menos uma pessoa." };
  const nomination = { people, story: cleanStory(input.story ?? ""), media: cleanMedia(input.media) };
  await setMyNomination(r.me.id, cat, nomination);
  return { ok: true, nomination };
}

// "Eu também indicaria essa": copies an existing story so both nominations merge into one candidate.
export async function support(cat: string, key: string): Promise<ActionResult> {
  const r = await nominatingAs(cat);
  if (!r.me) return { ok: false, error: r.error };
  const [people, noms] = await Promise.all([getParticipants(), getAllNominations()]);
  const s = storiesIn(cat, people, noms, r.me.id).find((x) => x.key === key);
  if (!s) return { ok: false, error: "Essa história não existe mais." };
  const nomination = { people: s.people, story: s.story, media: s.media };
  await setMyNomination(r.me.id, cat, nomination);
  return { ok: true, nomination };
}

// Restores a previous state (used by "Desfazer") or clears the nomination when null.
export async function restoreNomination(cat: string, previous: Nomination | null): Promise<ActionResult> {
  if (previous) return nominate(cat, { people: previous.people, story: previous.story, media: previous.media ?? [] });
  const r = await nominatingAs(cat);
  if (!r.me) return { ok: false, error: r.error };
  await setMyNomination(r.me.id, cat, null);
  return { ok: true, nomination: null };
}

export async function vote(cat: string, finalistId: string | null): Promise<ActionResult> {
  const me = await currentParticipant();
  if (!me) return { ok: false, error: "Sessão expirada, entra de novo com seu link." };
  if ((await getSettings()).phase !== "votacao") return { ok: false, error: "A votação não está aberta." };
  if (finalistId && !(await getFinalists())[cat]?.some((f) => f.id === finalistId))
    return { ok: false, error: "Essa opção não existe mais." };
  await setMyVote(me.id, cat, finalistId);
  return { ok: true };
}
