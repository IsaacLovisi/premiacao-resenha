// Pure helpers shared by server and client.

export function normalize(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .toLowerCase();
}

// Two nominations are "the same" when they name the same people and tell the same story
// (ignoring case, accents and punctuation).
export function nominationKey(people: string[], story: string) {
  return `${[...people].sort().join(",")}|${normalize(story)}`;
}
