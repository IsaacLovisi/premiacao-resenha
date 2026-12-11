import type { Category } from "./data";

const raw: [string, string][] = [
  ["Maior proporcionador de resenhas", "O cara que mais forneceu oportunidades de resenha"],
  ["Melhor come back", "Pessoa que parecia estar no fundo do poço, mas virou toda a situação"],
  ["Melhor plot twist", "História que não esperava que fosse acabar daquela maneira"],
  ["Melhor desenvolvimento de personagem", "Pessoa que teve o maior desenvolvimento"],
  ["Melhor assistência", ""],
  ["Melhor comediante", "Cara mais engraçado"],
  ["Farmada de aura da temporada", ""],
  ["Melhor piada", "Melhor piada contada por alguém"],
  ["Melhor casal", ""],
  ["No Context Man", "Frase mais absurda do no context"],
  ["Pessoa mais bonita do grupo", ""],
  ["Suíno de ferro", "Pessoa que mais quis bacon"],
  ["Fenderson", "Melhor instrumentista / melhor toca instrumento"],
  ["Toque de Midas", "Pessoa que mais resolveu cagadas"],
  ["Cupixa de Pandora", "Agente do caos / pessoa que mais fez merda"],
  ["Mão invisível do mercado capitalista", "Maior inimigo da CLT"],
  ["Maior Aventura", ""],
  ["Caracol de ouro", "Maior lerdão"],
  ["Tirinha de ouro", "Pessoa que é a mais engraçada sem fazer nada"],
  ["Medalha de São Migué", "Pessoa que mais deu desculpas"],
  ["Troféu NPC", "Fez nada essa temporada"],
  ["Puzzle de ouro", "Maior autista"],
  ["Einstein de Schrödinger", "Ou é muito burro, ou é muito gênio"],
  ["Avon de ouro", "Cabelo mais bonito"],
  ["Framboesa de ouro", "Pior pessoa da temporada"],
  ["São João de ouro", "Melhor pessoa da temporada"],
];

export const DEFAULT_CATEGORIES: Category[] = raw.map(([name, desc], i) => ({
  id: `c${String(i + 1).padStart(2, "0")}`,
  name,
  desc,
}));
