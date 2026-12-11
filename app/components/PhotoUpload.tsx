"use client";

import { useEffect, useRef, useState, useTransition } from "react";

const OUT = 400; // saved photo size (px)
const VIEW = 280; // crop window size on screen (px)
const MAX_ZOOM = 4;

type Pt = { x: number; y: number };

// Lets the person drag the photo to centre the face and zoom in before saving it as a 400×400 JPEG.
function Cropper({ src, onCancel, onDone }: { src: string; onCancel: () => void; onDone: (dataUrl: string) => void }) {
  const img = useRef<HTMLImageElement>(null);
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [off, setOff] = useState<Pt>({ x: 0, y: 0 });
  const pointers = useRef(new Map<number, Pt>());
  const pinch = useRef<{ dist: number; zoom: number } | null>(null);

  const base = nat ? VIEW / Math.min(nat.w, nat.h) : 1; // "cover" scale at zoom 1
  const scale = base * zoom;
  // Keep the photo covering the whole window (no empty edges).
  const clamp = (p: Pt, z = zoom): Pt => {
    if (!nat) return p;
    const mx = Math.max(0, (nat.w * base * z - VIEW) / 2);
    const my = Math.max(0, (nat.h * base * z - VIEW) / 2);
    return { x: Math.max(-mx, Math.min(mx, p.x)), y: Math.max(-my, Math.min(my, p.y)) };
  };
  const setZoomClamped = (z: number) => {
    const nz = Math.max(1, Math.min(MAX_ZOOM, z));
    setZoom(nz);
    setOff((o) => clamp(o, nz));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  const save = () => {
    if (!nat || !img.current) return;
    const k = OUT / VIEW;
    const c = document.createElement("canvas");
    c.width = c.height = OUT;
    const w = nat.w * scale;
    const h = nat.h * scale;
    c.getContext("2d")!.drawImage(img.current, (VIEW / 2 + off.x - w / 2) * k, (VIEW / 2 + off.y - h / 2) * k, w * k, h * k);
    onDone(c.toDataURL("image/jpeg", 0.85));
  };

  return (
    <div className="crop-overlay" onClick={onCancel}>
      <div className="crop-card" onClick={(e) => e.stopPropagation()}>
        <h2>Ajustar foto</h2>
        <p className="help" style={{ margin: "4px 0 16px" }}>
          Arraste pra centralizar e use o controle (ou a pinça) pra dar zoom.
        </p>
        <div
          className="crop-view"
          style={{ width: VIEW, height: VIEW }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (pointers.current.size === 2) {
              const [a, b] = [...pointers.current.values()];
              pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom };
            }
          }}
          onPointerMove={(e) => {
            const prev = pointers.current.get(e.pointerId);
            if (!prev) return;
            pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (pointers.current.size === 2 && pinch.current) {
              const [a, b] = [...pointers.current.values()];
              setZoomClamped((pinch.current.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.current.dist);
            } else if (pointers.current.size === 1) {
              setOff((o) => clamp({ x: o.x + e.clientX - prev.x, y: o.y + e.clientY - prev.y }));
            }
          }}
          onPointerUp={(e) => {
            pointers.current.delete(e.pointerId);
            if (pointers.current.size < 2) pinch.current = null;
          }}
          onPointerCancel={(e) => pointers.current.delete(e.pointerId)}
          onWheel={(e) => setZoomClamped(zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08))}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={img}
            src={src}
            alt=""
            draggable={false}
            onLoad={(e) => setNat({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
            style={
              nat
                ? {
                    width: nat.w * scale,
                    height: nat.h * scale,
                    transform: `translate(-50%, -50%) translate(${off.x}px, ${off.y}px)`,
                  }
                : { opacity: 0 }
            }
          />
          <span className="crop-ring" />
        </div>
        <div className="row" style={{ marginTop: 16, flexWrap: "nowrap" }}>
          <button type="button" className="icon-btn" onClick={() => setZoomClamped(zoom / 1.2)} aria-label="Menos zoom">
            −
          </button>
          <input
            type="range"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            onChange={(e) => setZoomClamped(Number(e.target.value))}
            aria-label="Zoom"
            style={{ flex: 1, accentColor: "var(--gold)" }}
          />
          <button type="button" className="icon-btn" onClick={() => setZoomClamped(zoom * 1.2)} aria-label="Mais zoom">
            +
          </button>
        </div>
        <div className="row" style={{ marginTop: 16, flexWrap: "nowrap" }}>
          <button type="button" className="btn secondary" style={{ flex: 1 }} onClick={onCancel}>
            Cancelar
          </button>
          <button type="button" className="btn" style={{ flex: 1 }} disabled={!nat} onClick={save}>
            Salvar foto
          </button>
        </div>
      </div>
    </div>
  );
}

export default function PhotoUpload({
  action,
  label = "Enviar foto",
}: {
  action: (dataUrl: string) => Promise<void>;
  label?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [src, setSrc] = useState<string | null>(null);
  const close = () => {
    if (src) URL.revokeObjectURL(src);
    setSrc(null);
  };
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) setSrc(URL.createObjectURL(file));
        }}
      />
      <button type="button" className="btn secondary sm" disabled={pending} onClick={() => input.current?.click()}>
        {pending ? "Enviando…" : label}
      </button>
      {src && (
        <Cropper
          src={src}
          onCancel={close}
          onDone={(dataUrl) => {
            close();
            start(async () => {
              try {
                await action(dataUrl);
              } catch {
                alert("Não consegui salvar essa foto. Tenta outra.");
              }
            });
          }}
        />
      )}
    </>
  );
}
