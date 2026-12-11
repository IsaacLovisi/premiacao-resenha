import { writeFile, mkdir } from "fs/promises";
import path from "path";
import { NextResponse, type NextRequest } from "next/server";
import {
  type Media,
  type NominationBallot,
  type Participant,
  type Phase,
  computeFinalists,
  freezeResults,
  getCategories,
  saveFinalists,
  saveVotes,
  setPhoto,
  setPin,
  updateSettings,
} from "@/lib/data";
import { db } from "@/lib/store";

// Dev-only: fills the in-memory store with fake friends, stories, media and votes.
// /dev/seed?fase=indicacoes|votacao|encerrado
const PEOPLE: [string, string, string, string | null][] = [
  ["voce", "Você (teste)", "TESTE1", "🙂"],
  ["lucas", "Lucas", "LUCAS1", "😎"],
  ["pedro", "Pedro", "PEDRO1", "🤠"],
  ["gabriel", "Gabriel", "GABRI1", "🥸"],
  ["mari", "Mariana", "MARIA1", "👩‍🦰"],
  ["ju", "Júlia", "JULIA1", "🧑‍🎤"],
  ["rafa", "Rafael", "RAFAE1", "🧔"],
  ["thiago", "Thiago", "THIAG1", null],
  ["bea", "Beatriz", "BEATR1", "👩‍🎨"],
];

const COLORS = [
  ["#f6d365", "#fda085"],
  ["#84fab0", "#8fd3f4"],
  ["#a18cd1", "#fbc2eb"],
  ["#fccb90", "#d57eeb"],
  ["#e0c3fc", "#8ec5fc"],
  ["#f093fb", "#f5576c"],
  ["#4facfe", "#00f2fe"],
  ["#43e97b", "#38f9d7"],
  ["#fa709a", "#fee140"],
];

const svg = (emoji: string, [a, b]: string[], w = 400, h = 400) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/><text x="${w / 2}" y="${h / 2 + Math.min(w, h) * 0.17}" font-size="${Math.min(w, h) * 0.5}" text-anchor="middle">${emoji}</text></svg>`;

// Mock "photos" written as SVG files so they go through the same /api/media path as real uploads.
const SCENES: Record<string, [string, string[]]> = {
  churrasco: ["🍖", ["#ff9a3d", "#7a2e0e"]],
  praia: ["🏖️", ["#5fd3ff", "#ffe29f"]],
  festa: ["🪩", ["#7b6cff", "#ff5fa2"]],
  carro: ["🚗", ["#2b2b2b", "#5fb4ff"]],
  pizza: ["🍕", ["#ffd23f", "#e63946"]],
  cachorro: ["🐶", ["#c9a27e", "#fdf0d5"]],
  fogo: ["🔥", ["#ff5a1f", "#3a0a00"]],
};
const img = (name: string): Media => ({ url: `/api/media/mock-${name}.svg`, kind: "image" });
const video: Media = { url: "/api/media/mock-video.mp4", kind: "video" };

// [category id, people, story, media] — several nominators may share one entry (= "apoio")
const STORIES: [string, string[], string, Media[]?][] = [
  ["c01", ["lucas"], "Organizou o churrasco de aniversário que virou festa até as 6h da manhã com gente que ninguém conhecia.", [img("churrasco"), img("festa")]],
  ["c01", ["pedro"], "Chamou todo mundo pra ver o jogo na casa dele e esqueceu que tinha viajado."],
  ["c01", ["mari"], "Criou o grupo 'Resenha Oficial 2' porque o primeiro ficou muito cheio. Agora são 4 grupos."],
  ["c01", ["rafa", "thiago"], "Inventaram a 'quinta do pastel' que já virou tradição e ninguém sabe como começou.", [video]],
  ["c01", ["bea"], "Toda vez que fala 'só uma cerveja' é certeza que vai até tarde."],
  ["c02", ["rafa"], "Levou um pé na bunda em março, passou dois meses ouvindo sertanejo e em junho tava namorando a crush do ensino médio."],
  ["c02", ["thiago"], "Reprovou em cálculo 3 vezes e passou na quarta com 10."],
  ["c03", ["gabriel", "bea"], "Brigaram feio no grupo por causa de pizza com abacaxi e uma semana depois apareceram juntos no rolê.", [img("pizza")]],
  ["c03", ["pedro"], "Foi pro aeroporto buscar a tia e voltou com um cachorro.", [img("cachorro")]],
  ["c03", ["ju"], "Disse que ia passar o fim de semana estudando. Apareceu nos stories de um show em outro estado."],
  ["c03", ["lucas", "mari"], "Viagem pra praia sem dinheiro que terminou com os dois vendendo água de coco pra pagar a gasolina.", [img("praia"), video]],
  ["c06", ["mari", "bea", "gabriel", "pedro"], "A gente foi pra casa de praia do tio do Pedro achando que ia ser um fim de semana tranquilo. Na primeira noite a Mariana inventou um campeonato de truco valendo a louça, a Beatriz perdeu e se recusou a lavar, virou um julgamento com advogado, testemunha e réplica, o Gabriel foi o juiz e condenou todo mundo, inclusive ele mesmo. No segundo dia acabou a luz, a gente cozinhou miojo na fogueira, o vizinho achou que era incêndio e chamou os bombeiros, que no fim ficaram pro churrasco. Até hoje o grupo dos bombeiros manda bom dia pra gente. No último dia ninguém achava a chave do carro e ela estava no congelador, dentro do pote de sorvete.", [img("praia"), img("festa"), video]],
  ["c06", ["mari", "bea", "gabriel", "pedro"], "A gente foi pra casa de praia do tio do Pedro achando que ia ser um fim de semana tranquilo. Na primeira noite a Mariana inventou um campeonato de truco valendo a louça, a Beatriz perdeu e se recusou a lavar, virou um julgamento com advogado, testemunha e réplica, o Gabriel foi o juiz e condenou todo mundo, inclusive ele mesmo. No segundo dia acabou a luz, a gente cozinhou miojo na fogueira, o vizinho achou que era incêndio e chamou os bombeiros, que no fim ficaram pro churrasco. Até hoje o grupo dos bombeiros manda bom dia pra gente. No último dia ninguém achava a chave do carro e ela estava no congelador, dentro do pote de sorvete.", [img("praia"), img("festa"), video]],
  ["c06", ["lucas"], "A imitação do professor de física no churrasco. Ninguém se recupera até hoje.", [video]],
  ["c06", ["ju"], ""],
  ["c08", ["mari"], "\"Por que o pinheiro não se perde? Porque ele tem uma pinha.\" E riu sozinha por 5 minutos."],
  ["c09", ["gabriel", "bea"], "O casal que ninguém shippava e agora é o mais estável do grupo.", [img("pizza")]],
  ["c09", ["rafa", "ju"], ""],
  ["c10", ["thiago"], "\"Eu não tô bêbado, eu tô só horizontal.\""],
  ["c10", ["pedro"], "\"Se o peixe nada, quem tem tudo é o tubarão.\""],
  ["c11", ["mari"], ""],
  ["c11", ["bea"], ""],
  ["c11", ["lucas"], ""],
  ["c15", ["pedro"], "Deixou a porta do carro aberta na praia e a maré levou a chave. E o celular. E o Thiago quase.", [img("carro"), img("praia")]],
  ["c15", ["thiago"], "Colocou fogo na churrasqueira com álcool 70 e ficou sem sobrancelha.", [img("fogo")]],
  ["c15", ["gabriel"], "Confundiu o grupo da família com o da resenha. Mandou áudio de 4 minutos."],
  ["c15", ["rafa"], "Pediu 40 pizzas em vez de 4 no app. Aceitaram. Chegaram."],
  ["c18", ["thiago"], "Chegou no rolê quando todo mundo já tava indo embora. Três vezes no mesmo mês."],
  ["c20", ["rafa"], "\"Não fui porque meu cachorro tava com ansiedade.\""],
  ["c21", ["gabriel"], "Ficou o ano inteiro no grupo só mandando figurinha."],
  ["c04", ["thiago"], "Começou o ano sem saber fritar ovo e terminou fazendo risoto pro grupo."],
  ["c05", ["ju"], "Apresentou o Rafael pra namorada atual dele num bloco de carnaval."],
  ["c07", ["bea"], "Entrou na festa de óculos escuros às 2 da manhã e ninguém questionou."],
  ["c12", ["pedro"], "Pediu bacon extra em todos os 14 pedidos de delivery do mês."],
  ["c13", ["rafa"], "Tocou Wonderwall no violão em 6 festas diferentes. A mesma música."],
  ["c14", ["mari"], "Resolveu o carro guinchado, a reserva perdida e a briga do grupo no mesmo dia."],
  ["c16", ["lucas"], "Vendeu brigadeiro, revendeu ingresso e ainda abriu um CNPJ."],
  ["c17", ["gabriel", "pedro"], "Foram pra praia de bicicleta. 80km. Voltaram de ônibus."],
  ["c19", ["thiago"], "Só de entrar na sala o grupo já começa a rir."],
  ["c22", ["ju"], "Organizou as fotos do ano inteiro em pastas por cor."],
  ["c23", ["rafa"], "Resolveu a prova de cálculo de cabeça e esqueceu o próprio CEP."],
  ["c24", ["bea"], "Mudou a cor do cabelo 5 vezes e ficou bom em todas."],
  ["c25", ["gabriel"], "Comeu o último pedaço da pizza de todo mundo sem perguntar."],
  ["c26", ["mari"], "Levou todo mundo pra casa depois de toda festa."],
];

export async function GET(req: NextRequest) {
  if (process.env.NODE_ENV === "production") return new NextResponse("Not found", { status: 404 });
  const fase = (req.nextUrl.searchParams.get("fase") ?? "indicacoes") as Phase;

  const dir = path.join(process.cwd(), ".uploads");
  await mkdir(dir, { recursive: true });
  for (const [name, [emoji, colors]] of Object.entries(SCENES))
    await writeFile(path.join(dir, `mock-${name}.svg`), svg(emoji, colors, 800, 1000));

  await db().del("participants", "photos", "nominations", "votes", "finalists", "results", "categories", "voteTimes");

  for (const [i, [id, name, code, emoji]] of PEOPLE.entries()) {
    const p: Participant = { id, name, code };
    await db().hset("participants", id, p);
    if (id !== "voce") await setPin(id, "1234"); // "Você (teste)" creates theirs on first visit
    if (emoji)
      await setPhoto(id, "data:image/svg+xml;base64," + Buffer.from(svg(emoji, COLORS[i % COLORS.length])).toString("base64"));
  }

  // Each fake friend (not "Você") nominates; every third story also gets a "supporter".
  const nominators = PEOPLE.slice(1).map(([id]) => id);
  const ballots: Record<string, NominationBallot> = {};
  STORIES.forEach(([cat, people, story, media = []], k) => {
    const candidates = [k, k + 1, k + 2, k + 3, k + 4, k + 5, k + 6, k + 7].map((x) => nominators[x % nominators.length]);
    const authors = candidates.filter((who) => !ballots[who]?.[cat]).slice(0, k % 3 === 0 ? 2 : 1);
    for (const who of authors) (ballots[who] ??= {})[cat] = { people, story, media };
  });
  for (const [who, ballot] of Object.entries(ballots)) await db().hset("nominations", who, ballot);

  if (fase !== "indicacoes") {
    const cats = await getCategories();
    const participants = PEOPLE.map(([id, name, code]) => ({ id, name, code }));
    const finalists = computeFinalists(cats, participants, ballots);
    await saveFinalists(finalists);
    // Everyone except "Você" votes, biased towards the first option so there are clear winners.
    for (const who of nominators) {
      const votes: Record<string, string> = {};
      for (const [cat, fs] of Object.entries(finalists)) {
        if (!fs.length) continue;
        const h = (who.charCodeAt(0) * 7 + who.length + cat.charCodeAt(2)) % 10;
        votes[cat] = fs[h < 6 ? 0 : h % fs.length].id;
      }
      await saveVotes(who, votes);
      await db().hset("voteTimes", who, { at: Date.now() - nominators.indexOf(who) * 47 * 60_000 });
    }
  }
  await updateSettings({ phase: fase });
  if (fase === "encerrado") await freezeResults();

  return NextResponse.redirect(new URL(fase === "encerrado" ? "/admin" : "/entrar/TESTE1", req.url));
}
