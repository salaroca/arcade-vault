"use client";

import { useMemo, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { GAMES } from "../../data/games";

export default function GameDetail({
  id,
  leaderboard,
  liveStats,
}: {
  id: string;
  leaderboard: ReactNode;
  liveStats?: { plays: number; best: number };
}) {
  const router = useRouter();
  const game = useMemo(() => GAMES.find((g) => g.id === id), [id]);

  if (!game)
    return (
      <div style={{ textAlign: "center", padding: 80 }}>
        <div className="pixel" style={{ color: "var(--magenta)" }}>
          JUEGO NO ENCONTRADO
        </div>
        <button
          className="btn ghost"
          style={{ marginTop: 20 }}
          onClick={() => router.push("/biblioteca")}
        >
          VOLVER
        </button>
      </div>
    );

  return (
    <div className="av-detail fade-in">
      <div>
        <div className="detail-cover">
          <div className={`cover-bg ${game.cover}`} />
          {game.cover === "cover-snake" && (
            <>
              <div
                style={{
                  position: "absolute",
                  top: "12%",
                  left: "6%",
                  width: 55,
                  height: 80,
                  backgroundImage: "url('/games/serpentina/fruits.png')",
                  backgroundSize: "1895px 221px",
                  backgroundPosition: "-17px -68px",
                  opacity: 0.92,
                }}
              />
              <div
                style={{
                  position: "absolute",
                  top: "8%",
                  left: "38%",
                  width: 55,
                  height: 80,
                  backgroundImage: "url('/games/serpentina/fruits.png')",
                  backgroundSize: "1895px 221px",
                  backgroundPosition: "-447px -68px",
                  opacity: 0.92,
                }}
              />
              <div
                style={{
                  position: "absolute",
                  top: "15%",
                  right: "8%",
                  width: 75,
                  height: 80,
                  backgroundImage: "url('/games/serpentina/fruits.png')",
                  backgroundSize: "1895px 221px",
                  backgroundPosition: "-867px -68px",
                  opacity: 0.92,
                }}
              />
              <div
                style={{
                  position: "absolute",
                  bottom: "18%",
                  left: "22%",
                  width: 55,
                  height: 80,
                  backgroundImage: "url('/games/serpentina/fruits.png')",
                  backgroundSize: "1895px 221px",
                  backgroundPosition: "-533px -68px",
                  opacity: 0.92,
                }}
              />
              <div
                style={{
                  position: "absolute",
                  bottom: "14%",
                  right: "14%",
                  width: 55,
                  height: 80,
                  backgroundImage: "url('/games/serpentina/fruits.png')",
                  backgroundSize: "1895px 221px",
                  backgroundPosition: "-1393px -68px",
                  opacity: 0.92,
                }}
              />
            </>
          )}
        </div>
        <div style={{ marginTop: 20 }} className="detail-info">
          <div className="detail-tags">
            <span>{game.cat}</span>
            <span>1 JUGADOR</span>
            <span>TECLADO / TÁCTIL</span>
            <span>RETRO 1985</span>
          </div>
          <h2 className="neon-cyan">{game.title}</h2>
          <p>{game.long}</p>
          <div className="stat-strip">
            <div>
              <div className="l">Partidas</div>
              <div className="v">
                {liveStats ? liveStats.plays.toLocaleString("es-ES") : game.plays}
              </div>
            </div>
            <div>
              <div className="l">Mejor global</div>
              <div
                className="v"
                style={{
                  color: "var(--magenta)",
                  textShadow: "0 0 6px rgba(255,0,110,0.5)",
                }}
              >
                {(liveStats ? liveStats.best : game.best).toLocaleString("es-ES")}
              </div>
            </div>
            <div>
              <div className="l">Dificultad</div>
              <div
                className="v"
                style={{
                  color: "var(--yellow)",
                  textShadow: "0 0 6px rgba(245,255,0,0.5)",
                }}
              >
                ★ ★ ★ ☆ ☆
              </div>
            </div>
          </div>
          <div className="detail-actions">
            <button
              className="btn xl pulse"
              onClick={() =>
                router.push(id === "frogger" ? "/games/frogger/play" : `/juego/${id}/jugar`)
              }
            >
              ▶ JUGAR AHORA
            </button>
            <button className="btn ghost lg" onClick={() => router.push("/biblioteca")}>
              VOLVER AL VAULT
            </button>
          </div>
        </div>
      </div>

      <aside>{leaderboard}</aside>
    </div>
  );
}
