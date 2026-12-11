"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CategoryResult, Media, PersonRef, ResultEntry, SeasonStats } from "@/lib/data";
import { IconArrowLeft, IconArrowRight, IconSound, IconTrophy } from "../../components/Icons";
import { Avatar, AvatarStack, namesOf } from "../../components/People";
import { CategoryTitle, sfxFor } from "./CategoryFx";
import { sound } from "./sound";
import { TvCarousel } from "./TvCarousel";
import { type StatSlide, buildStatSlides } from "./StatSlides";

type Step =
  | { kind: "start" }
  | { kind: "intro"; r: CategoryResult; n: number }
  | { kind: "nominee"; r: CategoryResult; n: number; e: ResultEntry; k: number }
  | { kind: "winner"; r: CategoryResult; n: number }
  | { kind: "gallery"; r: CategoryResult; n: number; media: Media[]; captions: string[] }
  | { kind: "stat"; slide: StatSlide }
  | { kind: "end" };

const CONFETTI = ["#f0b429", "#ffd978", "#fff4d6", "#1f1d1a", "#c98a00"];

function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 110 }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.8,
        duration: 2.6 + Math.random() * 2.6,
        color: CONFETTI[i % CONFETTI.length],
        rotate: Math.random() * 360,
      })),
    [],
  );
  return (
    <>
      {pieces.map((p, i) => (
        <span
          key={i}
          className="confetti"
          style={{
            left: `${p.left}%`,
            background: p.color,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
            transform: `rotate(${p.rotate}deg)`,
          }}
        />
      ))}
    </>
  );
}

// Award-show dressing for the drumroll: two sweeping spotlights and twinkling gold specks.
function Spotlights() {
  const specks = useMemo(
    () =>
      Array.from({ length: 46 }, () => ({
        left: Math.random() * 100,
        top: Math.random() * 100,
        size: 2 + Math.random() * 4,
        delay: Math.random() * 2.4,
        dur: 1.2 + Math.random() * 1.6,
      })),
    [],
  );
  return (
    <div className="spotlights" aria-hidden>
      <span className="beam left" />
      <span className="beam right" />
      {specks.map((s, k) => (
        <i
          key={k}
          className="speck"
          style={{
            left: `${s.left}%`,
            top: `${s.top}%`,
            width: s.size,
            height: s.size,
            animationDelay: `${s.delay}s`,
            animationDuration: `${s.dur}s`,
          }}
        />
      ))}
    </div>
  );
}

// Photos floating around "E o prêmio vai para…": the category's nominees, topped up with random
// friends when there are few, and trimmed (always keeping the winners) only when there are too many.
const FLOAT_MIN = 6;
const FLOAT_MAX = 12;

const shuffle = <T,>(xs: T[]) => {
  const a = [...xs];
  for (let k = a.length - 1; k > 0; k--) {
    const j = Math.floor(Math.random() * (k + 1));
    [a[k], a[j]] = [a[j], a[k]];
  }
  return a;
};

function pickFloaters(r: CategoryResult, everyone: PersonRef[]) {
  const uniq = (ps: PersonRef[]) => [...new Map(ps.map((p) => [p.id, p])).values()];
  const winners = uniq(r.winners.flatMap((w) => w.people));
  let list = uniq(r.ranking.flatMap((e) => e.people));
  if (list.length > FLOAT_MAX) {
    const others = shuffle(list.filter((p) => !winners.some((w) => w.id === p.id)));
    list = [...winners, ...others].slice(0, Math.max(FLOAT_MAX, winners.length));
  } else if (list.length < FLOAT_MIN) {
    const extra = shuffle(everyone.filter((p) => !list.some((x) => x.id === p.id)));
    list = [...list, ...extra].slice(0, FLOAT_MIN);
  }
  return { people: shuffle(list), winners: new Set(winners.map((w) => w.id)) };
}

function Floaters({
  r,
  everyone,
  revealed,
  onTick,
}: {
  r: CategoryResult;
  everyone: PersonRef[];
  revealed: boolean;
  onTick?: () => void;
}) {
  // Spread around an ellipse so the middle stays free for the text.
  const items = useMemo(() => {
    const { people, winners } = pickFloaters(r, everyone);
    const turn = Math.random() * Math.PI * 2;
    return people.map((p, k) => {
      const a = turn + (k / people.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      return {
        p,
        win: winners.has(p.id),
        x: 50 + Math.cos(a) * (36 + Math.random() * 6),
        y: 50 + Math.sin(a) * (34 + Math.random() * 6),
        size: 90 + Math.random() * 60,
        dur: 2.4 + Math.random() * 1.8,
        delay: -Math.random() * 4,
        // Three random waypoints per photo, so each one wanders on its own path.
        path: [1, 2, 3].map(() => ({
          x: (Math.random() - 0.5) * 240,
          y: (Math.random() - 0.5) * 160,
          r: (Math.random() - 0.5) * 30,
          s: 0.85 + Math.random() * 0.3,
        })),
      };
    });
  }, [r, everyone]);
  const refs = useRef(new Map<string, HTMLDivElement>());

  // Roulette: one random photo lights up at a time, faster and faster. Purely random, so it gives nothing away.
  const [hot, setHot] = useState(-1);
  useEffect(() => {
    if (revealed) return setHot(-1);
    let delay = 420;
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      setHot((h) => {
        let n = Math.floor(Math.random() * items.length);
        if (n === h && items.length > 1) n = (n + 1) % items.length;
        return n;
      });
      onTick?.();
      delay = Math.max(80, delay * 0.82);
      t = setTimeout(tick, delay);
    };
    t = setTimeout(tick, 300);
    return () => clearTimeout(t);
  }, [revealed, items.length]);

  useLayoutEffect(() => {
    if (!revealed) return;
    // Freeze each winner where it is right now, then fly it onto its spot in the winner layout.
    for (const it of items) {
      const el = refs.current.get(it.p.id);
      if (!el || !it.win) continue;
      const now = el.getBoundingClientRect();
      Object.assign(el.style, {
        animation: "none",
        transition: "none",
        left: `${now.left}px`,
        top: `${now.top}px`,
        width: `${now.width}px`,
        height: `${now.height}px`,
        transform: "none",
        opacity: "1",
      });
    }
    const raf = requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        for (const it of items) {
          const el = refs.current.get(it.p.id);
          const target = document.querySelector(`.fit .win-avatars [data-pid="${it.p.id}"]`);
          if (!el || !it.win || !target) continue;
          const t = target.getBoundingClientRect();
          Object.assign(el.style, {
            transition: "left 0.9s cubic-bezier(0.5, 0, 0.2, 1), top 0.9s cubic-bezier(0.5, 0, 0.2, 1), width 0.9s, height 0.9s",
            left: `${t.left}px`,
            top: `${t.top}px`,
            width: `${t.width}px`,
            height: `${t.height}px`,
          });
        }
      }),
    );
    return () => cancelAnimationFrame(raf);
  }, [revealed, items]);

  return (
    <div className={`floaters${revealed ? " revealed" : ""}`} aria-hidden>
      {items.map((it) => (
        <div
          key={it.p.id}
          ref={(el) => {
            if (el) refs.current.set(it.p.id, el);
          }}
          className={`floater${it.win ? " win" : ""}${!revealed && items[hot]?.p.id === it.p.id ? " hot" : ""}`}
          style={
            {
              left: `calc(${it.x}% - ${it.size / 2}px)`,
              top: `calc(${it.y}% - ${it.size / 2}px)`,
              width: it.size,
              height: it.size,
              animationDuration: `${it.dur}s`,
              animationDelay: `${it.delay}s`,
              ...Object.fromEntries(
                it.path.flatMap((w, n) => [
                  [`--x${n + 1}`, `${w.x}px`],
                  [`--y${n + 1}`, `${w.y}px`],
                  [`--r${n + 1}`, `${w.r}deg`],
                  [`--s${n + 1}`, w.s],
                ]),
              ),
            } as React.CSSProperties
          }
        >
          <Avatar person={it.p} size={Math.round(it.size)} />
        </div>
      ))}
    </div>
  );
}

// Safety net for any TV size and any content: if a slide is taller or wider than the stage,
// it is scaled down as a whole instead of being cut off.
function Fit({ children }: { children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const measure = () => {
      if (!box.current || !inner.current) return;
      // Layout height only: animated words that start off-screen (transforms) must not count.
      setScale(Math.min(1, box.current.clientHeight / inner.current.offsetHeight));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box.current!);
    ro.observe(inner.current!);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="fit" ref={box}>
      <div className="fit-inner" ref={inner} style={{ transform: scale < 1 ? `scale(${scale})` : undefined }}>
        {children}
      </div>
    </div>
  );
}

const SCROLL_PX_PER_S = 26;

// The nominee slide is where a story is told: if it's longer than the box, it scrolls by itself,
// slowly, like a teleprompter (after a pause to start reading), instead of being cut off.
function Teleprompter({ text }: { text: string }) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLParagraphElement>(null);
  const [scroll, setScroll] = useState<{ px: number; s: number } | null>(null);
  useLayoutEffect(() => {
    const extra = inner.current!.offsetHeight - box.current!.clientHeight;
    setScroll(extra > 4 ? { px: extra, s: extra / SCROLL_PX_PER_S } : null);
  }, [text]);
  return (
    <div ref={box} className={`tv-prompter${scroll ? " scrolling" : ""}`}>
      <p
        ref={inner}
        className="tv-text full"
        style={
          scroll
            ? ({ animation: `prompter ${scroll.s}s linear 2.5s forwards`, "--scroll": `-${scroll.px}px` } as React.CSSProperties)
            : undefined
        }
      >
        {text}
      </p>
    </div>
  );
}

function Nominee({ e, label }: { e: ResultEntry; label: string }) {
  const m = e.media[0];
  return (
    <div className={`tv-nominee${m ? "" : " no-media"}`}>
      {m ? (
        <TvCarousel media={e.media} onVideo={(playing) => sound.duck(playing)} />
      ) : (
        <AvatarStack people={e.people} size={300} />
      )}
      <div>
        <span className="kicker">{label}</span>
        {m && (
          <div style={{ marginTop: "2vh" }}>
            <AvatarStack people={e.people} size={72} />
          </div>
        )}
        <div className="tv-names">{namesOf(e.people)}</div>
        {e.story && <Teleprompter text={e.story} />}
      </div>
    </div>
  );
}

export default function Ceremony({
  results,
  stats,
  sounds = {},
}: {
  results: CategoryResult[];
  stats?: SeasonStats;
  sounds?: Record<string, string>;
}) {
  useEffect(() => sound.setFiles(sounds), [sounds]);
  // Nominees are shown in a fixed shuffled order so the ranking doesn't give the winner away.
  const steps: Step[] = useMemo(
    () => [
      { kind: "start" },
      ...results.flatMap((r, i) => {
        const shuffled = [...r.ranking].sort((a, b) => a.id.localeCompare(b.id));
        return [
          { kind: "intro" as const, r, n: i + 1 },
          ...shuffled.map((e, k) => ({ kind: "nominee" as const, r, n: i + 1, e, k })),
          { kind: "winner" as const, r, n: i + 1 },
          // "As provas": every photo and video of the winning story, right after the reveal.
          ...(r.winners.some((w) => w.media.length)
            ? [
                {
                  kind: "gallery" as const,
                  r,
                  n: i + 1,
                  media: r.winners.flatMap((w) => w.media),
                  captions: r.winners.flatMap((w) => w.media.map(() => namesOf(w.people))),
                },
              ]
            : []),
        ];
      }),
      ...(stats ? buildStatSlides(stats).map((slide) => ({ kind: "stat" as const, slide })) : []),
      { kind: "end" },
    ],
    [results, stats],
  );
  const [i, setI] = useState(0);
  const [drum, setDrum] = useState(false);

  // Sound: on by default, remembered per browser; browsers only allow audio after a click or key.
  const [soundOn, setSoundOn] = useState(true);
  useEffect(() => {
    try {
      if (localStorage.getItem("awards-sound") === "off") setSoundOn(false);
    } catch {}
    const unlock = () => sound.unlock();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);
  useEffect(() => sound.setEnabled(soundOn), [soundOn]);
  const toggleSound = useCallback(() => {
    sound.unlock();
    setSoundOn((on) => {
      try {
        localStorage.setItem("awards-sound", on ? "off" : "on");
      } catch {}
      return !on;
    });
  }, []);
  // Right after the reveal, the winner's floating photo flies into place before the real one shows.
  const [landing, setLanding] = useState(false);
  const wasDrum = useRef(false);
  useEffect(() => {
    if (wasDrum.current && !drum && steps[i].kind === "winner") {
      sound.confettiPop();
      sound.fanfare();
      sound.duck(false);
      setLanding(true);
      const t = setTimeout(() => setLanding(false), 1300);
      wasDrum.current = drum;
      return () => clearTimeout(t);
    }
    // Any other change (moving to another slide, starting a drumroll) ends the reveal glow.
    wasDrum.current = drum;
    setLanding(false);
  }, [drum, i, steps]);
  const everyone = useMemo(() => {
    const m = new Map<string, PersonRef>();
    for (const r of results) for (const e of r.ranking) for (const p of e.people) m.set(p.id, p);
    return [...m.values()];
  }, [results]);

  const goTo = useCallback(
    (next: number) => {
      next = Math.max(0, Math.min(steps.length - 1, next));
      if (next === i) return;
      setI(next);
      setDrum(next > i && steps[next].kind === "winner");
    },
    [i, steps],
  );
  const go = useCallback((d: number) => goTo(i + d), [goTo, i]);
  const skipToWinner = useCallback(() => {
    const w = steps.findIndex((s, k) => k > i && s.kind === "winner");
    if (w > 0) goTo(w);
  }, [goTo, i, steps]);

  useEffect(() => {
    if (!drum) return;
    const t = setTimeout(() => setDrum(false), 3200);
    return () => clearTimeout(t);
  }, [drum, i]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (["ArrowRight", " ", "Enter", "PageDown"].includes(e.key)) {
        e.preventDefault();
        // During the drumroll only the arrow reveals the winner early, so a stray key can't spoil it.
        if (!drum) go(1);
        else if (e.key === "ArrowRight") setDrum(false);
      } else if (["ArrowLeft", "Backspace", "PageUp"].includes(e.key)) {
        e.preventDefault();
        go(-1);
      } else if (e.key === "v" && !drum) {
        skipToWinner();
      } else if (e.key === "m") {
        toggleSound();
      } else if (e.key === "f") {
        if (document.fullscreenElement) document.exitFullscreen();
        else document.documentElement.requestFullscreen?.();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, drum, skipToWinner, toggleSound]);

  // Sound cues for each kind of slide.
  useEffect(() => {
    const st = steps[i];
    if (st.kind === "winner") {
      if (!drum) return;
      sound.duck(true);
      return sound.drumroll(3.2);
    }
    sound.duck(false);
    if (st.kind === "intro") {
      sound.play("whoosh");
      const fx = sfxFor(st.r.category);
      if (!fx) return;
      const t = setTimeout(() => sound.play(fx), 500);
      return () => clearTimeout(t);
    }
    if (st.kind === "nominee" || st.kind === "gallery") sound.play("whoosh");
    if (st.kind === "stat") st.slide.flood ? sound.fanfare() : sound.play("whoosh");
    if (st.kind === "end") {
      sound.fanfare();
      sound.fadeOutMusic();
    }
  }, [i, drum, steps]);

  const step = steps[i];
  const flood = step.kind === "intro" || (step.kind === "winner" && !drum) || (step.kind === "stat" && step.slide.flood);

  const confetti = (step.kind === "winner" && !drum && step.r.winners.length > 0) || (step.kind === "stat" && step.slide.confetti);

  return (
    <main className={`stage${flood ? " flood" : ""}${landing ? " landing" : ""}`} onClick={() => !drum && go(1)}>
      {confetti && <Confetti key={`confetti-${i}`} />}
      {step.kind === "winner" && drum && <Spotlights key={`spot-${i}`} />}
      {landing && <div className="burst" key={`burst-${i}`} />}
      {step.kind === "winner" && (drum || landing) && (
        <Floaters key={`floaters-${i}`} r={step.r} everyone={everyone} revealed={!drum} onTick={() => sound.tick()} />
      )}
      <Fit key={`${i}-${drum}`}>
      {step.kind === "start" && (
        <>
          <span className="medal" style={{ width: "12vh", height: "12vh" }}>
            <IconTrophy size={64} />
          </span>
          <div className="big">Premiação da Resenha</div>
          <p className="kicker" style={{ marginTop: "4vh" }}>
            {results.length} categorias · clique ou espaço avança · ← volta · V pula pro vencedor · F tela cheia · M liga/desliga o som
          </p>
        </>
      )}

      {step.kind === "intro" && (
        <div key={i} style={{ animation: "fade-up 0.6s both" }}>
          <span className="kicker">
            Categoria {step.n} de {results.length}
          </span>
          <div className="big">
            <CategoryTitle cat={step.r.category} />
          </div>
          {step.r.category.desc && (
            <p style={{ fontSize: "clamp(1.1rem, 2vw, 2rem)", marginTop: "3vh", opacity: 0.8 }}>{step.r.category.desc}</p>
          )}
          <p className="kicker" style={{ marginTop: "5vh" }}>
            {step.r.ranking.length} {step.r.ranking.length === 1 ? "indicado" : "indicados"}
          </p>
        </div>
      )}

      {step.kind === "nominee" && (
        <Nominee key={i} e={step.e} label={`${step.r.category.name} · indicado ${step.k + 1} de ${step.r.ranking.length}`} />
      )}

      {step.kind === "winner" &&
        (drum ? (
          <div key="drum">
            <span className="kicker">{step.r.category.name}</span>
            <div className="big shimmer">
              E o prêmio vai para
              <span className="dots">
                <i>.</i>
                <i>.</i>
                <i>.</i>
              </span>
            </div>
          </div>
        ) : (
          <>
            <span className="kicker">{step.r.category.name}</span>
            {step.r.winners.length === 0 ? (
              <div className="tv-winner-name" style={{ marginTop: "3vh" }}>
                Ninguém votou
              </div>
            ) : (
              <>
                {step.r.winners.length > 1 && <span className="kicker">Empate!</span>}
                <div className="win-avatars" style={{ margin: "4vh 0 2vh", display: "flex", gap: "4vw", justifyContent: "center", flexWrap: "wrap" }}>
                  {step.r.winners.map((w) => (
                    <AvatarStack key={w.id} people={w.people} size={200} />
                  ))}
                </div>
                {step.r.winners.map((w) => (
                  <div key={w.id} className="tv-winner-name">
                    {namesOf(w.people)}
                  </div>
                ))}
                {step.r.winners.length === 1 && step.r.winners[0].story && (
                  <p className="tv-text" style={{ maxWidth: "70vw", margin: "3vh auto 0", "--lines": 3 } as React.CSSProperties}>
                    {step.r.winners[0].story}
                  </p>
                )}
                <p className="kicker" style={{ marginTop: "3vh" }}>
                  {step.r.winners[0].votes} de {step.r.totalVotes} votos
                </p>
              </>
            )}
          </>
        ))}

      {step.kind === "gallery" && (
        <div key={i} style={{ width: "100%", animation: "fade-up 0.5s both" }}>
          <span className="kicker">
            {step.r.category.name} · as provas de {namesOf(step.r.winners.flatMap((w) => w.people))}
          </span>
          <TvCarousel big media={step.media} captions={step.captions} onVideo={(playing) => sound.duck(playing)} />
          <p className="kicker" style={{ marginTop: "1.5vh" }}>
            ↑ ↓ troca a foto ou vídeo · → próxima categoria
          </p>
        </div>
      )}

      {step.kind === "stat" && (
        <div key={step.slide.id} style={{ animation: "fade-up 0.5s both", width: "100%" }}>
          {step.slide.body}
        </div>
      )}

      {step.kind === "end" && (
        <>
          <div className="big">Até a próxima temporada!</div>
          <p style={{ marginTop: "4vh" }}>
            <a href="/admin" onClick={(e) => e.stopPropagation()}>
              Voltar ao painel
            </a>
          </p>
        </>
      )}
      </Fit>

      <div className="controls" onClick={(e) => e.stopPropagation()}>
        <button className="icon-btn" onClick={() => go(-1)} disabled={i === 0} aria-label="Voltar">
          <IconArrowLeft />
        </button>
        <span className="row" style={{ gap: 8 }}>
          <button className="icon-btn" onClick={toggleSound} aria-label={soundOn ? "Desligar som" : "Ligar som"} title="M">
            <IconSound on={soundOn} />
          </button>
          {step.kind === "nominee" && (
            <button className="btn sm" onClick={skipToWinner}>
              Pular pro vencedor
            </button>
          )}
        </span>
        <button
          className="icon-btn"
          onClick={() => (drum ? setDrum(false) : go(1))}
          disabled={!drum && i === steps.length - 1}
          aria-label={drum ? "Mostrar vencedor agora" : "Avançar"}
        >
          <IconArrowRight />
        </button>
      </div>
    </main>
  );
}
