import type { PersonRef } from "@/lib/data";

export const photoUrl = (p: PersonRef) => (p.photo ? `/foto/${p.id}?v=${p.photo}` : null);

export const namesOf = (people: PersonRef[]) =>
  people.length <= 1
    ? (people[0]?.name ?? "")
    : `${people.slice(0, -1).map((p) => p.name).join(", ")} & ${people[people.length - 1].name}`;

export function Avatar({ person, size = 44 }: { person: PersonRef; size?: number }) {
  const url = photoUrl(person);
  const initials = person.name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="avatar" data-pid={person.id} src={url} alt={person.name} width={size} height={size} style={{ width: size, height: size }} />
  ) : (
    <span className="avatar initials" data-pid={person.id} style={{ width: size, height: size, fontSize: size * 0.38 }} aria-label={person.name}>
      {initials}
    </span>
  );
}

export function AvatarStack({ people, size = 44 }: { people: PersonRef[]; size?: number }) {
  return (
    <span className="avatar-stack" style={{ fontSize: size }}>
      {people.map((p) => (
        <Avatar key={p.id} person={p} size={size} />
      ))}
    </span>
  );
}

// Checkbox chips for choosing one or more people; works without JS inside a plain <form>.
export function PeoplePicker({
  name,
  people,
  selected = [],
}: {
  name: string;
  people: PersonRef[];
  selected?: string[];
}) {
  return (
    <div className="chips">
      {people.map((p) => (
        <label key={p.id} className="chip">
          <input type="checkbox" name={name} value={p.id} defaultChecked={selected.includes(p.id)} />
          <Avatar person={p} size={26} />
          <span>{p.name}</span>
        </label>
      ))}
    </div>
  );
}
