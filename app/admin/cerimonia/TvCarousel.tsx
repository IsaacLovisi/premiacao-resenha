"use client";

import { useEffect, useState } from "react";
import type { Media } from "@/lib/data";

const PHOTO_SECONDS = 5;

// Shows a story's photos and videos one at a time: photos advance after a few seconds, videos play to
// the end (with sound) and then advance. ↑/↓ or the thumbnails move between items by hand.
export function TvCarousel({
  media,
  captions,
  big,
  onVideo,
}: {
  media: Media[];
  captions?: string[];
  big?: boolean;
  onVideo?: (playing: boolean) => void;
}) {
  const [i, setI] = useState(0);
  const m = media[i];
  const many = media.length > 1;
  const next = () => setI((x) => (x + 1) % media.length);

  useEffect(() => {
    if (!many || m.kind !== "image") return;
    const t = setTimeout(next, PHOTO_SECONDS * 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, many]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown") setI((x) => (x + 1) % media.length);
      if (e.key === "ArrowUp") setI((x) => (x - 1 + media.length) % media.length);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      onVideo?.(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [media.length]);

  return (
    <div className={`tv-carousel${big ? " big" : ""}`} onClick={(e) => e.stopPropagation()}>
      <div className="frame">
        {m.kind === "video" ? (
          <video
            key={m.url}
            src={m.url}
            autoPlay
            playsInline
            loop={!many}
            onPlay={() => onVideo?.(true)}
            onPause={() => onVideo?.(false)}
            onEnded={() => {
              onVideo?.(false);
              if (many) next();
            }}
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={m.url} src={m.url} alt="" />
        )}
        {captions?.[i] && <span className="caption">{captions[i]}</span>}
        {many && (
          <span className="count">
            {i + 1} / {media.length}
          </span>
        )}
      </div>
      {many && (
        <div className="thumbs">
          {media.map((x, k) => (
            <button key={x.url} className={k === i ? "on" : ""} onClick={() => setI(k)} aria-label={`Mídia ${k + 1}`}>
              {x.kind === "video" ? (
                <video src={`${x.url}#t=0.1`} muted preload="metadata" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={x.url} alt="" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
