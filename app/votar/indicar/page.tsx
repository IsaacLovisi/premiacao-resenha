import { redirect } from "next/navigation";
import { blobMode } from "@/lib/blob";
import { currentParticipant } from "@/lib/auth";
import { getAllNominations, getCategories, getParticipants, getSettings, storiesIn, toRef } from "@/lib/data";
import NominationFlow, { type OtherStory } from "./NominationFlow";

export const dynamic = "force-dynamic";

export default async function Indicar({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const me = await currentParticipant();
  if (!me) redirect("/");
  if (!me.pin) redirect("/votar"); // first visit: create the name + CPF digits access first
  const settings = await getSettings();
  if (settings.phase !== "indicacoes") redirect("/votar");
  const closes = settings.schedule?.indicacoesAte;

  const [cats, participants, noms] = await Promise.all([getCategories(), getParticipants(), getAllNominations()]);
  const mine = noms[me.id] ?? {};
  // Other people's stories, without saying who wrote them.
  const others: Record<string, OtherStory[]> = Object.fromEntries(
    cats.map((c) => [
      c.id,
      storiesIn(c.id, participants, noms, me.id).map(({ key, people, story, media }) => ({ key, people, story, media })),
    ]),
  );

  // ?c=N opens a category; first visit shows "how it works"; otherwise resume at the first open one.
  const asked = Number((await searchParams).c);
  const firstOpen = cats.findIndex((c) => !mine[c.id]);
  const start =
    (await searchParams).c !== undefined && Number.isInteger(asked) && asked >= 0 && asked <= cats.length
      ? asked
      : Object.keys(mine).length === 0
        ? -1
        : firstOpen < 0
          ? cats.length
          : firstOpen;

  return (
    <NominationFlow
      cats={cats.map(({ id, name, desc }) => ({ id, name, desc }))}
      people={participants.map(toRef)}
      others={others}
      initialMine={mine}
      start={start}
      blobMode={blobMode()}
      deadline={closes ? { at: closes, label: "Fecha" } : undefined}
    />
  );
}
