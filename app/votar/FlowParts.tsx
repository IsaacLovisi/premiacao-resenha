"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Countdown from "../components/Countdown";
import { IconArrowLeft, IconCheck, IconInfo } from "../components/Icons";

export interface FlowCategory {
  id: string;
  name: string;
  desc: string;
}

// Sticky header: back to the hub, a count, and a swipeable strip to jump to any category.
export function FlowTop({
  cats,
  index,
  isDone,
  onJump,
  deadline,
}: {
  cats: FlowCategory[];
  index: number;
  isDone: (id: string) => boolean;
  onJump: (i: number) => void;
  deadline?: { at: number; label: string };
}) {
  const strip = useRef<HTMLDivElement>(null);
  const done = cats.filter((c) => isDone(c.id)).length;

  useEffect(() => {
    const el = strip.current?.querySelector<HTMLElement>("[aria-current=true]");
    if (el && strip.current) {
      const s = strip.current;
      s.scrollTo({ left: el.offsetLeft - s.clientWidth / 2 + el.clientWidth / 2, behavior: "smooth" });
    }
  }, [index]);

  return (
    <div className="flow-top">
      <div className="row">
        <Link href="/votar" className="back">
          <IconArrowLeft size={18} /> Início
        </Link>
        <span className="count">
          {done} de {cats.length} feitas
        </span>
      </div>
      <div className="cat-strip" ref={strip} aria-label="Categorias">
        {cats.map((c, i) => (
          <button
            key={c.id}
            className={`cat-chip${isDone(c.id) ? " done" : ""}`}
            aria-current={i === index}
            onClick={() => onJump(i)}
          >
            <span className="n">{isDone(c.id) ? <IconCheck size={12} /> : i + 1}</span>
            <span className="ellipsis">{c.name}</span>
          </button>
        ))}
      </div>
      {deadline && <Countdown at={deadline.at} label={deadline.label} />}
    </div>
  );
}

export function CategoryTitle({
  cat,
  index,
  total,
  onPrev,
}: {
  cat: FlowCategory;
  index: number;
  total: number;
  onPrev?: () => void;
}) {
  return (
    <div className="cat-title">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <span className="tag">
          Categoria {index + 1} de {total}
        </span>
        {onPrev && (
          <button className="btn text sm" onClick={onPrev}>
            Anterior
          </button>
        )}
      </div>
      <h1>{cat.name}</h1>
      {cat.desc && <p>{cat.desc}</p>}
    </div>
  );
}

export function Instruction({ children }: { children: React.ReactNode }) {
  return (
    <div className="instruction">
      <IconInfo />
      <span>{children}</span>
    </div>
  );
}

// "How it works" screen shown before the first category.
export function HowItWorks({ title, steps, onStart }: { title: string; steps: React.ReactNode[]; onStart: () => void }) {
  return (
    <main className="container">
      <div className="page-head">
        <Link href="/votar" className="back">
          <IconArrowLeft size={18} /> Início
        </Link>
      </div>
      <h1 style={{ marginTop: 8 }}>{title}</h1>
      <div className="list" style={{ marginTop: 20 }}>
        {steps.map((s, i) => (
          <div key={i} className="list-row" style={{ alignItems: "flex-start" }}>
            <span className="medal" style={{ fontWeight: 800 }}>
              {i + 1}
            </span>
            <span className="grow">{s}</span>
          </div>
        ))}
      </div>
      <div className="bottom-bar">
        <div className="inner">
          <button className="btn lg" onClick={onStart}>
            Entendi, começar
          </button>
        </div>
      </div>
    </main>
  );
}

// Each category opens with its name in the middle of the screen; after a moment (or a tap) the name
// slides up into the section title and the options appear below it. Going back skips the intro.
export function useCategoryIntro(index: number, goingBack = false) {
  const [intro, setIntro] = useState(!goingBack);
  useEffect(() => {
    if (goingBack) {
      setIntro(false);
      return;
    }
    setIntro(true);
    const t = setTimeout(() => setIntro(false), 1400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);
  return [intro, () => setIntro(false)] as const;
}

export function CategoryHero({
  cat,
  index,
  total,
  intro,
  onSkip,
  onPrev,
  hint,
}: {
  cat: FlowCategory;
  index: number;
  total: number;
  intro: boolean;
  onSkip: () => void;
  onPrev?: () => void;
  hint: string;
}) {
  const hero = useRef<HTMLElement>(null);
  const tag = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const desc = useRef<HTMLParagraphElement>(null);
  // How to draw the intro on top of the final layout: card height, vertical offset and title scale.
  const [m, setM] = useState<{ height: number; natural: number; dy: number; scale: number; grow: number } | null>(null);
  const [animate, setAnimate] = useState(false);

  useLayoutEffect(() => {
    const el = hero.current!;
    const t = title.current!;
    const natural = el.offsetHeight;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const height = Math.max(320, window.innerHeight - top - 16);
    // Scale the title up as far as its longest line allows.
    const range = document.createRange();
    range.selectNodeContents(t);
    const longest = Math.max(1, ...[...range.getClientRects()].map((r) => r.width));
    const scale = Math.max(1, Math.min(2.2, (el.clientWidth - 40) / longest));
    const grow = t.offsetHeight * (scale - 1);
    const start = tag.current!.offsetTop;
    const end = desc.current ? desc.current.offsetTop + desc.current.offsetHeight : t.offsetTop + t.offsetHeight;
    const dy = (height - (end - start + grow)) / 2 - start;
    setM({ height, natural, dy, scale, grow });
    // Turn transitions on only after the intro pose has been painted.
    let raf = requestAnimationFrame(() => (raf = requestAnimationFrame(() => setAnimate(true))));
    return () => cancelAnimationFrame(raf);
  }, []);

  // The card shrinks to its own final height (not 0) so text and card move in step.
  const on = intro && m;
  return (
    <section
      ref={hero}
      className={`cat-hero${intro ? " intro" : ""}${animate ? "" : " static"}`}
      style={{ minHeight: m ? (on ? m.height : m.natural) : 0, visibility: m ? undefined : "hidden" }}
      onClick={() => intro && onSkip()}
    >
      <div
        ref={tag}
        className="row fl"
        style={{ justifyContent: "space-between", transform: on ? `translateY(${m.dy}px)` : undefined }}
      >
        <span className="tag">
          Categoria {index + 1} de {total}
        </span>
        {onPrev && (
          <button
            className="btn text sm"
            style={{ color: "inherit", visibility: intro ? "hidden" : undefined }}
            onClick={onPrev}
          >
            Anterior
          </button>
        )}
      </div>
      <h1 ref={title} className="fl" style={{ transform: on ? `translateY(${m.dy}px) scale(${m.scale})` : undefined }}>
        {cat.name}
      </h1>
      {cat.desc && (
        <p ref={desc} className="desc fl" style={{ transform: on ? `translateY(${m.dy + m.grow}px)` : undefined }}>
          {cat.desc}
        </p>
      )}
      <p className="hint">{hint}</p>
    </section>
  );
}
