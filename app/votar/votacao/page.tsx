import { createHash } from "crypto";
import { redirect } from "next/navigation";
import { currentParticipant } from "@/lib/auth";
import { getAllVotes, getCategories, getFinalists, getPeopleRefs, getSettings } from "@/lib/data";
import VoteFlow, { type VoteOption } from "./VoteFlow";

export const dynamic = "force-dynamic";

// Stable per-voter order, so nobody always sees the most nominated story first.
const shuffleFor = <T extends { id: string }>(seed: string, items: T[]) =>
  [...items].sort((a, b) => {
    const h = (x: string) => createHash("md5").update(seed + x).digest("hex");
    return h(a.id).localeCompare(h(b.id));
  });

export default async function Votacao({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const me = await currentParticipant();
  if (!me) redirect("/");
  if (!me.pin) redirect("/votar"); // first visit: create the name + CPF digits access first
  const settings = await getSettings();
  if (settings.phase !== "votacao") redirect("/votar");
  const closes = settings.schedule?.votacaoAte;

  const [allCats, finalists, people, votes] = await Promise.all([
    getCategories(),
    getFinalists(),
    getPeopleRefs(),
    getAllVotes(),
  ]);
  const cats = allCats.filter((c) => finalists[c.id]?.length).map(({ id, name, desc }) => ({ id, name, desc }));
  const options: Record<string, VoteOption[]> = Object.fromEntries(
    cats.map((c) => [
      c.id,
      shuffleFor(me.id, finalists[c.id]).map((f) => ({ id: f.id, people: f.people, story: f.story, media: f.media ?? [] })),
    ]),
  );
  const mine = votes[me.id] ?? {};

  const raw = (await searchParams).c;
  const asked = Number(raw);
  const firstOpen = cats.findIndex((c) => !mine[c.id]);
  const start =
    raw !== undefined && Number.isInteger(asked) && asked >= 0 && asked <= cats.length
      ? asked
      : Object.keys(mine).length === 0
        ? -1
        : firstOpen < 0
          ? cats.length
          : firstOpen;

  return (
    <VoteFlow
      cats={cats}
      options={options}
      people={people}
      initialVotes={mine}
      start={start}
      deadline={closes ? { at: closes, label: "Fecha" } : undefined}
    />
  );
}
