"use client";

import { useEffect, useRef, useState } from "react";
import type { Media, PersonRef } from "@/lib/data";
import { IconPlay, IconX } from "./Icons";
import { AvatarStack, namesOf } from "./People";

export interface StoryView {
  people: PersonRef[];
  story: string;
  media: Media[];
}

export function MediaViewer({ media, onClose }: { media: Media; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div
      className="viewer"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      {media.kind === "video" ? (
        <video src={media.url} controls autoPlay playsInline onClick={(e) => e.stopPropagation()} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={media.url} alt="" />
      )}
      <button className="icon-btn" onClick={onClose} aria-label="Fechar">
        <IconX />
      </button>
    </div>
  );
}

// Thumbnails; tapping one opens it full screen (and never triggers the card it sits in).
export function MediaStrip({ media }: { media: Media[] }) {
  const [open, setOpen] = useState<Media | null>(null);
  if (!media.length) return null;
  return (
    <>
      <div className="media-strip">
        {media.map((m) => (
          <button
            key={m.url}
            type="button"
            className="media-thumb"
            aria-label={m.kind === "video" ? "Ver vídeo" : "Ver foto"}
            onClick={(e) => {
              e.stopPropagation();
              setOpen(m);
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
      {open && <MediaViewer media={open} onClose={() => setOpen(null)} />}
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
      {s.story && <p className="story-text">{s.story}</p>}
      <MediaStrip media={s.media} />
      {footer && <div className="story-foot">{footer}</div>}
    </div>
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
