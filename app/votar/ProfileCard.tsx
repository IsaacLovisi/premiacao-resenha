"use client";

import { useState, useTransition } from "react";
import { MAX_NAME } from "@/lib/constants";
import type { PersonRef } from "@/lib/data";
import { renameMe, uploadMyPhoto } from "../actions";
import { Avatar } from "../components/People";
import PhotoUpload from "../components/PhotoUpload";

// "Seu perfil": the participant can fix their own name and photo.
export default function ProfileCard({ me }: { me: PersonRef }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(me.name);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="card" style={{ marginTop: 16 }}>
      <div className="row" style={{ flexWrap: "nowrap", gap: 14 }}>
        <Avatar person={me} size={56} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="muted small">Seu perfil</div>
          <strong className="ellipsis" style={{ display: "block", fontSize: "1.1rem" }}>
            {me.name}
          </strong>
          <div className="muted small">Nome e foto aparecem nas histórias e na TV.</div>
        </div>
      </div>
      {editing ? (
        <form
          className="stack"
          style={{ marginTop: 14 }}
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const err = await renameMe(name);
              setError(err);
              if (!err) setEditing(false);
            });
          }}
        >
          <input
            type="text"
            value={name}
            maxLength={MAX_NAME}
            autoFocus
            onChange={(e) => setName(e.target.value)}
            aria-label="Seu nome"
          />
          {error && <div className="msg err">{error}</div>}
          <div className="row">
            <button type="button" className="btn secondary sm" onClick={() => (setEditing(false), setName(me.name), setError(null))}>
              Cancelar
            </button>
            <button className="btn sm" disabled={pending || !name.trim()}>
              {pending ? "Salvando…" : "Salvar nome"}
            </button>
          </div>
        </form>
      ) : (
        <div className="row" style={{ marginTop: 14 }}>
          <PhotoUpload action={uploadMyPhoto} label={me.photo ? "Trocar foto" : "Colocar foto"} />
          <button type="button" className="btn secondary sm" onClick={() => setEditing(true)}>
            Mudar nome
          </button>
        </div>
      )}
    </div>
  );
}
