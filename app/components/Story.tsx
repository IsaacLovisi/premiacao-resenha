"use client";

import { useEffect, useRef, useState } from "react";
import type { Media, PersonRef } from "@/lib/data";
import { IconArrowLeft, IconArrowRight, IconPlay, IconX } from "./Icons";
import { AvatarStack, namesOf } from "./People";

export interface StoryView {
  people: PersonRef[];
  story: string;
  media: Media[];
}

// Full-screen viewer that pages through all of a story's photos and videos (arrows, keys or swipe).
export function MediaViewer({ items, start, onClose }: { items: Media[]; start: number; onClose: () => void }) {
  const [i, setI] = useState(start);
  const touch = useRef<number | null>(null);
  const go = (d: number) => setI((x) => Math.max(0, Math.min(items.length - 1, x + d)));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onClose, items.length]);
  const m = items[i];
  return (
    <div
      className="viewer"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touch.current === null) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        touch.current = null;
        if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
      }}
    >
      {m.kind === "video" ? (
        <video key={m.url} src={m.url} controls autoPlay playsInline onClick={(e) => e.stopPropagation()} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={m.url} src={m.url} alt="" onClick={(e) => e.stopPropagation()} />
      )}
      <button className="icon-btn close" onClick={onClose} aria-label="Fechar">
        <IconX />
      </button>
      {items.length > 1 && (
        <>
          <button
            className="icon-btn nav prev"
            disabled={i === 0}
            onClick={(e) => {
              e.stopPropagation();
              go(-1);
            }}
            aria-label="Anterior"
          >
            <IconArrowLeft />
          </button>
          <button
            className="icon-btn nav next"
            disabled={i === items.length - 1}
            onClick={(e) => {
              e.stopPropagation();
              go(1);
            }}
            aria-label="Próxima"
          >
            <IconArrowRight />
          </button>
          <span className="viewer-count">
            {i + 1} / {items.length}
          </span>
        </>
      )}
    </div>
  );
}

// Thumbnails; tapping one opens the viewer on it (and never triggers the card it sits in).
export function MediaStrip({ media }: { media: Media[] }) {
  const [open, setOpen] = useState<number | null>(null);
  if (!media.length) return null;
  return (
    <>
      <div className="media-strip">
        {media.map((m, k) => (
          <button
            key={m.url}
            type="button"
            className="media-thumb"
            aria-label={m.kind === "video" ? "Ver vídeo" : "Ver foto"}
            onClick={(e) => {
              e.stopPropagation();
              setOpen(k);
            }}
          >
            {m.kind === "video" ? (
              <>
                <video src={`${m.url}#t=0.1`} muted playsInline preload="metadata" />
                <span className="play">
                  <IconPlay />
                </span>
              </>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={m.url} alt="" loading="lazy" />
            )}
          </button>
        ))}
      </div>
      {open !== null && <MediaViewer items={media} start={open} onClose={() => setOpen(null)} />}
    </>
  );
}

export function StoryCard({
  s,
  selected,
  onTap,
  badge,
  footer,
}: {
  s: StoryView;
  selected?: boolean;
  onTap?: () => void;
  badge?: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div
      role={onTap ? "button" : undefined}
      tabIndex={onTap ? 0 : undefined}
      className={`story-card${onTap ? " tappable" : ""}${selected ? " selected" : ""}`}
      onClick={onTap}
      onKeyDown={(e) => {
        if (onTap && (e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) {
          e.preventDefault();
          onTap();
        }
      }}
    >
      <div className="story-head">
        <AvatarStack people={s.people} size={44} />
        <span className="story-names">{namesOf(s.people)}</span>
        {badge}
      </div>
      {s.story && <StoryText text={s.story} />}
      <MediaStrip media={s.media} />
      {footer && <div className="story-foot">{footer}</div>}
    </div>
  );
}

const LONG_STORY = 420;

// Long stories start as a few lines with "Ler tudo", so a list of them stays scannable.
function StoryText({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > LONG_STORY || text.split("\n").length > 7;
  return (
    <>
      <p className={`story-text${long && !open ? " clamped" : ""}`}>{text}</p>
      {long && (
        <button
          type="button"
          className="btn text sm read-more"
          onClick={(e) => {
            e.stopPropagation();
            setOpen((o) => !o);
          }}
        >
          {open ? "Mostrar menos" : "Ler tudo"}
        </button>
      )}
    </>
  );
}

export type ToastState = { text: string; error?: boolean } | null;

export function useToast() {
  const [toast, setToast] = useState<ToastState>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = (t: ToastState) => {
    clearTimeout(timer.current);
    setToast(t);
    if (t) timer.current = setTimeout(() => setToast(null), 4000);
  };
  const node = toast && (
    <div className={`toast${toast.error ? " err" : ""}`} role="status">
      <span>{toast.text}</span>
    </div>
  );
  return { show, node };
}
