"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Category } from "@/lib/data";
import type { Sfx } from "./sound";

// One themed animation per original category, applied to a keyword of its name.
// Categories added later (or renamed so the keyword is gone) just show their name plainly.
type Fx =
  | "wave"
  | "comeback"
  | "twist"
  | "grow"
  | "pass"
  | "laugh"
  | "aura"
  | "chick"
  | "couple"
  | "scramble"
  | "shine"
  | "iron"
  | "strum"
  | "midas"
  | "chaos"
  | "invisible"
  | "forest"
  | "spiral"
  | "comic"
  | "sneak"
  | "npc"
  | "puzzle"
  | "quantum"
  | "perfume"
  | "droop"
  | "halo";

const THEMES: Record<string, { word: string; fx: Fx; sfx: Sfx }> = {
  c01: { word: "resenhas", fx: "wave", sfx: "boing" }, // Maior proporcionador de resenhas
  c02: { word: "back", fx: "comeback", sfx: "whoosh" }, // Melhor come back
  c03: { word: "twist", fx: "twist", sfx: "boing" }, // Melhor plot twist
  c04: { word: "desenvolvimento", fx: "grow", sfx: "rise" }, // Melhor desenvolvimento de personagem
  c05: { word: "assistência", fx: "pass", sfx: "whoosh" }, // Melhor assistência
  c06: { word: "comediante", fx: "laugh", sfx: "boing" }, // Melhor comediante
  c07: { word: "aura", fx: "aura", sfx: "choir" }, // Farmada de aura da temporada
  c08: { word: "piada", fx: "chick", sfx: "chick" }, // Melhor piada: the last "a" hatches into a chick that "pia"
  c09: { word: "casal", fx: "couple", sfx: "chime" }, // Melhor casal
  c10: { word: "no context", fx: "scramble", sfx: "glitch" }, // No Context Man
  c11: { word: "bonita", fx: "shine", sfx: "sparkle" }, // Pessoa mais bonita do grupo
  c12: { word: "ferro", fx: "iron", sfx: "ironpig" }, // Suíno de ferro
  c13: { word: "fenderson", fx: "strum", sfx: "pluck" }, // Fenderson
  c14: { word: "midas", fx: "midas", sfx: "chime" }, // Toque de Midas
  c15: { word: "pandora", fx: "chaos", sfx: "glitch" }, // Cupixa de Pandora
  c16: { word: "invisível", fx: "invisible", sfx: "whoosh" }, // Mão invisível do mercado capitalista
  c17: { word: "aventura", fx: "forest", sfx: "forest" }, // Maior Aventura
  c18: { word: "caracol", fx: "spiral", sfx: "slow" }, // Caracol de ouro
  c19: { word: "tirinha", fx: "comic", sfx: "boing" }, // Tirinha de ouro
  c20: { word: "migué", fx: "sneak", sfx: "sneak" }, // Medalha de São Migué
  c21: { word: "npc", fx: "npc", sfx: "npc" }, // Troféu NPC
  c22: { word: "puzzle", fx: "puzzle", sfx: "clicks" }, // Puzzle de ouro
  c23: { word: "schrödinger", fx: "quantum", sfx: "glitch" }, // Einstein de Schrödinger
  c24: { word: "avon", fx: "perfume", sfx: "spray" }, // Avon de ouro
  c25: { word: "framboesa", fx: "droop", sfx: "trombone" }, // Framboesa de ouro
  c26: { word: "são joão", fx: "halo", sfx: "choir" }, // São João de ouro
};

const RANDOM_LETTERS: Fx[] = ["chaos", "puzzle", "droop"];
const NPC_LINE = "Olá, viajante! Belo dia hoje, não?";

function themeFor(cat: Category) {
  const t = THEMES[cat.id];
  if (!t) return null;
  const at = cat.name.toLocaleLowerCase("pt-BR").indexOf(t.word);
  return at < 0 ? null : { ...t, at };
}

/** The sound effect that goes with a category's opening animation, if it has one. */
export function sfxFor(cat: Category): Sfx | null {
  return themeFor(cat)?.sfx ?? null;
}

/* ---------- little illustrations (flat, outlined in the stage ink color) ---------- */

const INK = "#2a1d00";

const Chick = () => (
  <svg className="chick" viewBox="0 0 40 40" aria-hidden>
    <ellipse cx="19" cy="27" rx="13" ry="10.5" fill="#fff6a8" stroke={INK} strokeWidth="2.2" />
    <path d="M12 26 q6 5 11 0" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />
    <circle cx="23" cy="14" r="8.5" fill="#fff6a8" stroke={INK} strokeWidth="2.2" />
    <circle cx="26" cy="12" r="1.8" fill={INK} />
    <g className="beak">
      <path d="M30.5 13 L38 15 L30.5 17 Z" fill="#ff9a1f" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
    </g>
    <path d="M15 37 v2.5 M22 37 v2.5" stroke="#ff9a1f" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);

const Tree = () => (
  <svg viewBox="0 0 60 80" aria-hidden>
    <rect x="26" y="50" width="8" height="30" rx="2" fill={INK} />
    <circle cx="30" cy="30" r="20" fill={INK} />
    <circle cx="16" cy="40" r="13" fill={INK} />
    <circle cx="44" cy="40" r="13" fill={INK} />
  </svg>
);

const Mushroom = () => (
  <svg viewBox="0 0 40 40" aria-hidden>
    <path d="M4 22 Q20 0 36 22 Z" fill="#e2442f" stroke={INK} strokeWidth="2.5" />
    <circle cx="14" cy="15" r="3" fill="#fff" />
    <circle cx="25" cy="12" r="2.5" fill="#fff" />
    <rect x="14" y="22" width="12" height="15" rx="4" fill="#fff6e0" stroke={INK} strokeWidth="2.5" />
  </svg>
);

const Bush = () => (
  <svg viewBox="0 0 60 30" aria-hidden>
    <path d="M2 30 Q2 12 16 14 Q20 0 34 8 Q46 2 50 16 Q60 16 58 30 Z" fill={INK} />
  </svg>
);

const Bird = () => (
  <svg viewBox="0 0 30 16" aria-hidden>
    <path d="M1 8 Q8 0 15 8 Q22 0 29 8" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
  </svg>
);

const Walker = () => (
  <svg className="walker-svg" viewBox="0 0 30 50" aria-hidden>
    <circle cx="15" cy="7" r="6" fill={INK} />
    <rect x="10" y="14" width="10" height="17" rx="4" fill={INK} />
    <rect x="18" y="15" width="8" height="12" rx="3" fill={INK} />
    <g className="legs" stroke={INK} strokeWidth="4" strokeLinecap="round">
      <line className="leg a" x1="13" y1="30" x2="10" y2="47" />
      <line className="leg b" x1="17" y1="30" x2="20" y2="47" />
    </g>
  </svg>
);

// A blocky pig, in the spirit of a certain block game.
const Pig = () => (
  <svg viewBox="0 0 64 40" aria-hidden>
    <rect x="16" y="8" width="40" height="22" fill="#f2a1ae" stroke={INK} strokeWidth="2.5" />
    <rect x="2" y="4" width="20" height="20" fill="#f2a1ae" stroke={INK} strokeWidth="2.5" />
    <rect x="0" y="12" width="9" height="7" fill="#e07b8d" stroke={INK} strokeWidth="2" />
    <rect x="2" y="14" width="2" height="3" fill={INK} />
    <rect x="5" y="14" width="2" height="3" fill={INK} />
    <rect x="8" y="8" width="3" height="3" fill={INK} />
    <rect x="16" y="8" width="3" height="3" fill={INK} />
    {[18, 28, 42, 50].map((x) => (
      <rect key={x} x={x} y="30" width="6" height="9" fill="#e07b8d" stroke={INK} strokeWidth="2" />
    ))}
  </svg>
);

const Bottle = () => (
  <svg viewBox="0 0 40 56" aria-hidden>
    <rect x="16" y="2" width="8" height="8" rx="2" fill={INK} />
    <path d="M24 6 h8 q5 0 5 5" fill="none" stroke={INK} strokeWidth="2.5" />
    <circle cx="37" cy="14" r="3.5" fill="#e98fb0" stroke={INK} strokeWidth="2" />
    <rect x="6" y="12" width="28" height="40" rx="9" fill="#ffd3e4" stroke={INK} strokeWidth="2.5" />
    <rect x="11" y="22" width="6" height="22" rx="3" fill="#fff" opacity="0.7" />
  </svg>
);

/* ---------- special words ---------- */

// "No Context": random characters that settle letter by letter.
function Scramble({ text }: { text: string }) {
  const [shown, setShown] = useState(text);
  useEffect(() => {
    const chars = "#%&@$?!*<>/\\ABCDEFGHJKLMNPQRSTUVWXYZ";
    const t0 = performance.now();
    const id = setInterval(() => {
      const done = Math.floor((performance.now() - t0 - 500) / 90);
      setShown(
        [...text]
          .map((ch, k) => (ch === " " || k < done ? ch : chars[Math.floor(Math.random() * chars.length)]))
          .join(""),
      );
      if (done > text.length) clearInterval(id);
    }, 50);
    return () => clearInterval(id);
  }, [text]);
  return <>{shown}</>;
}

// Troféu NPC: a comic balloon types a stock NPC line.
function NpcBalloon() {
  const [n, setN] = useState(0);
  useEffect(() => {
    let id: ReturnType<typeof setInterval>;
    const start = setTimeout(() => {
      id = setInterval(() => setN((x) => (x >= NPC_LINE.length ? x : x + 1)), 45);
    }, 800);
    return () => {
      clearTimeout(start);
      clearInterval(id);
    };
  }, []);
  return (
    <span className="npc-balloon" aria-hidden>
      {NPC_LINE.slice(0, n)}
      <span className="cursor">▌</span>
    </span>
  );
}

// Caracol de ouro: the letters coil into the outer turn of a snail shell, a spiral line draws the
// rest of the shell, and the snail's body slides out underneath.
function Spiral({ word }: { word: string }) {
  const box = useRef<HTMLSpanElement>(null);
  const [layout, setLayout] = useState<{ vars: React.CSSProperties[]; shell: React.CSSProperties; d: string; body: React.CSSProperties } | null>(null);
  useLayoutEffect(() => {
    const el = box.current!;
    const letters = [...el.querySelectorAll<HTMLElement>(".ch")];
    const em = parseFloat(getComputedStyle(el).fontSize);
    const cx = el.offsetWidth / 2;
    const mid = el.offsetHeight / 2;
    const R0 = 1.25 * em; // outer radius
    const pitch = 0.11 * em; // how much the radius shrinks per radian
    const s = 0.78; // letter scale on the shell
    const radius = (a: number) => R0 - pitch * a;
    // Walk clockwise from the left, spacing letters by their real widths.
    let a = 0;
    const vars = letters.map((l, k) => {
      if (k > 0) a += ((letters[k - 1].offsetWidth + l.offsetWidth) / 2) * s * 1.05 / radius(a);
      const theta = Math.PI + a;
      const r = radius(a);
      return {
        "--i": k,
        "--tx": `${cx + Math.cos(theta) * r - (l.offsetLeft + l.offsetWidth / 2)}px`,
        "--ty": `${Math.sin(theta) * r}px`,
        "--tr": `${((theta + Math.PI / 2) * 180) / Math.PI}deg`,
        "--ts": s,
      } as React.CSSProperties;
    });
    // The line picks up right after the last letter and keeps winding, tighter, into the centre.
    const pts: string[] = [];
    const start = a + 0.35;
    for (let t = start; ; t += 0.06) {
      const r = radius(start) - 0.12 * em - 0.15 * em * (t - start);
      if (r < 0.06 * em) break;
      pts.push(`${(R0 + Math.cos(Math.PI + t) * r).toFixed(1)},${(R0 + Math.sin(Math.PI + t) * r).toFixed(1)}`);
    }
    setLayout({
      vars,
      d: `M${pts.join(" L")}`,
      shell: { left: cx - R0, top: mid - R0, width: 2 * R0, height: 2 * R0 },
      body: { left: cx - 0.9 * em, top: mid + R0 - 0.62 * em, width: 2.6 * em, height: 0.87 * em },
    });
  }, [word]);
  return (
    <span ref={box} className="fx fx-spiral">
      {layout && (
        <>
          <svg className="shell" style={layout.shell} viewBox={`0 0 ${layout.shell.width} ${layout.shell.height}`} aria-hidden>
            <path d={layout.d} pathLength={1} />
          </svg>
          <svg className="snail-body" style={layout.body} viewBox="0 0 120 40" aria-hidden>
            <path d="M4 34 Q2 24 20 22 L86 20 Q98 19 100 8" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" />
            <path d="M4 34 L104 34 Q112 34 110 24 L104 10" fill="#fff0c2" stroke={INK} strokeWidth="5" strokeLinejoin="round" />
            <path d="M101 12 L94 -6 M106 12 L112 -6" stroke={INK} strokeWidth="4" strokeLinecap="round" />
            <circle cx="94" cy="-8" r="4" fill={INK} />
            <circle cx="112" cy="-8" r="4" fill={INK} />
          </svg>
        </>
      )}
      {[...word].map((ch, k) => (
        <span key={k} className="ch" style={layout?.vars[k] ?? ({ "--i": k } as React.CSSProperties)}>
          {ch}
        </span>
      ))}
    </span>
  );
}

export function CategoryTitle({ cat }: { cat: Category }) {
  const t = themeFor(cat);
  const word = t ? cat.name.slice(t.at, t.at + t.word.length) : "";
  const half = Math.ceil(word.length / 2);
  const rand = useMemo(
    () =>
      [...word].map(() => ({
        rx: `${(Math.random() - 0.5) * 120}vw`,
        ry: `${(Math.random() - 0.5) * 90}vh`,
        rr: `${(Math.floor(Math.random() * 8) - 4) * 90}deg`,
        rot: `${(Math.random() - 0.5) * 40}deg`,
        d: `${Math.random() * 0.5}s`,
      })),
    [word],
  );
  if (!t) return <>{cat.name}</>;
  const before = cat.name.slice(0, t.at);
  const after = cat.name.slice(t.at + t.word.length);

  if (t.fx === "spiral")
    return (
      <>
        {before}
        <Spiral word={word} />
        {after}
      </>
    );

  const n = word.length;
  const letters =
    t.fx === "scramble" ? (
      <Scramble text={word} />
    ) : (
      [...word].map((ch, k) => (
        <span
          key={k}
          className={`ch${t.fx === "chick" && k === n - 1 ? " hatch" : ""}`}
          style={
            {
              "--i": k,
              "--dir": k < half ? -1 : 1,
              // when the explorer passes this letter (forest)
              "--pass": `${1.2 + (3.4 * (k + 0.5)) / n}s`,
              ...(RANDOM_LETTERS.includes(t.fx)
                ? { "--rx": rand[k].rx, "--ry": rand[k].ry, "--rr": rand[k].rr, "--rot": rand[k].rot, "--d": rand[k].d }
                : {}),
            } as React.CSSProperties
          }
        >
          {t.fx === "chick" && k === n - 1 ? <span className="glyph">{ch}</span> : ch}
          {t.fx === "chick" && k === n - 1 && (
            <span className="chick-wrap">
              <Chick />
              <span className="piu p1">piu!</span>
              <span className="piu p2">piu!</span>
            </span>
          )}
        </span>
      ))
    );

  return (
    <>
      {before}
      <span className={`fx fx-${t.fx}`} data-text={word}>
        {t.fx === "forest" && (
          <span className="scene" aria-hidden>
            <span className="tree">
              <Tree />
            </span>
            <span className="bird b1">
              <Bird />
            </span>
            <span className="bird b2">
              <Bird />
            </span>
            <span className="bird b3">
              <Bird />
            </span>
            <span className="mushroom">
              <Mushroom />
            </span>
            <span className="bush u1">
              <Bush />
            </span>
            <span className="bush u2">
              <Bush />
            </span>
            <span className="walker">
              <Walker />
            </span>
          </span>
        )}
        {t.fx === "iron" && (
          <>
            <span className="pig" aria-hidden>
              <Pig />
              <span className="poof" />
            </span>
            {/* the drop: Minecraft's raw porkchop, bobbing and spinning like an item on the ground */}
            <span className="bacon" aria-hidden>
              <span className="bacon-shadow" />
              <span className="bacon-bob">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/img/porkchop.png" alt="" />
              </span>
            </span>
          </>
        )}
        {t.fx === "perfume" && (
          <span className="perfume" aria-hidden>
            <span className="bottle">
              <Bottle />
            </span>
            {Array.from({ length: 9 }, (_, k) => (
              <i key={k} className="mist" style={{ "--k": k } as React.CSSProperties} />
            ))}
            {["✦", "♥", "✿", "✦", "♥"].map((c, k) => (
              <span key={k} className="float" style={{ "--k": k } as React.CSSProperties}>
                {c}
              </span>
            ))}
            <span className="scent s1">〰</span>
            <span className="scent s2">〰</span>
          </span>
        )}
        {t.fx === "npc" && <NpcBalloon />}
        {letters}
      </span>
      {after}
    </>
  );
}
