"use client";

import { useRef, useTransition } from "react";

const SIZE = 400;

// Square-crops and shrinks the picture in the browser so it fits comfortably in Redis.
async function toSquareJpeg(file: File) {
  const bmp = await createImageBitmap(file);
  const s = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  canvas.getContext("2d")!.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, SIZE, SIZE);
  return canvas.toDataURL("image/jpeg", 0.85);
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
          if (!file) return;
          start(async () => {
            try {
              await action(await toSquareJpeg(file));
            } catch {
              alert("Não consegui usar essa imagem. Tenta outra (JPG ou PNG).");
            }
          });
        }}
      />
      <button type="button" className="btn secondary sm" disabled={pending} onClick={() => input.current?.click()}>
        {pending ? "Enviando…" : label}
      </button>
    </>
  );
}
