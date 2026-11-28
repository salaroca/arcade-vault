"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { GAMES } from "../data/games";
import type { Score } from "../../lib/supabase/scores";

interface Props {
  scoresByGame: Record<string, Score[]>;
}

export default function SalonClient({ scoresByGame }: Props) {
  const router = useRouter();
  const [tab, setTab] = useState(GAMES[0].id);

  const rows = scoresByGame[tab] ?? [];
  const game = GAMES.find((g) => g.id === tab);

  const fmt = (s: Score) =>
    new Date(s.created_at).toLocaleDateString("es-ES", {
      day: "2-digit",
      month: "2-digit",
      year: "2-digit",
    });

  return (
    <div className="av-hall fade-in">
      <div className="hall-head">
        <h1>SALÓN DE LA FAMA</h1>
        <p className="pixel" style={{ fontSize: 10 }}>
          LOS NOMBRES QUE NUNCA SE BORRAN DE LA PANTALLA
        </p>
      </div>

      <div className="hall-tabs">
        {GAMES.map((g) => (
          <button
            key={g.id}
            className={`chip${tab === g.id ? " active" : ""}`}
            onClick={() => setTab(g.id)}
          >
            {g.title}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <div
          className="pixel"
          style={{
            textAlign: "center",
            padding: "60px 0",
            color: "var(--ink-faint)",
            fontSize: 10,
            letterSpacing: "0.14em",
          }}
        >
          SIN PUNTUACIONES AÚN EN {game?.title}
        </div>
      ) : (
        <>
          <div className="podium">
            <div className="podium-slot silver">
              <div className="rank-num">02</div>
              <div className="name">{rows[1]?.player_name ?? "—"}</div>
              <div className="score">{(rows[1]?.score ?? 0).toLocaleString("es-ES")}</div>
              <div className="date">{rows[1] ? fmt(rows[1]) : "—"}</div>
            </div>
            <div className="podium-slot gold">
              <div
                className="pixel"
                style={{ fontSize: 9, color: "var(--gold)", letterSpacing: "0.18em" }}
              >
                CAMPEÓN
              </div>
              <div className="rank-num" style={{ fontSize: 36, marginTop: 4 }}>
                01
              </div>
              <div className="name">{rows[0]?.player_name ?? "—"}</div>
              <div className="score" style={{ fontSize: 20 }}>
                {(rows[0]?.score ?? 0).toLocaleString("es-ES")}
              </div>
              <div className="date">{rows[0] ? fmt(rows[0]) : "—"}</div>
            </div>
            <div className="podium-slot bronze">
              <div className="rank-num">03</div>
              <div className="name">{rows[2]?.player_name ?? "—"}</div>
              <div className="score">{(rows[2]?.score ?? 0).toLocaleString("es-ES")}</div>
              <div className="date">{rows[2] ? fmt(rows[2]) : "—"}</div>
            </div>
          </div>

          <div className="hall-table">
            <div className="th">
              <div>RANGO</div>
              <div>JUGADOR</div>
              <div>PUNTUACIÓN</div>
              <div>FECHA</div>
            </div>
            {rows.map((r, i) => (
              <div
                key={r.id}
                className={`tr${i === 0 ? " top1" : i === 1 ? " top2" : i === 2 ? " top3" : ""}`}
                style={{ animationDelay: `${i * 50}ms` }}
              >
                <div className="rk">#{String(i + 1).padStart(2, "0")}</div>
                <div className="pl">{r.player_name}</div>
                <div className="sc">{r.score.toLocaleString("es-ES")}</div>
                <div className="dt">{fmt(r)}</div>
              </div>
            ))}
          </div>
        </>
      )}

      <div style={{ textAlign: "center", marginTop: 32 }}>
        <button className="btn lg" onClick={() => router.push("/biblioteca")}>
          VOLVER A LA BIBLIOTECA
        </button>
      </div>
    </div>
  );
}
