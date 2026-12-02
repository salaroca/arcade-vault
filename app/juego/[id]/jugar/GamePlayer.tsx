"use client";

import { useState, useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useUser } from "../../../context/UserContext";
import { GAMES } from "../../../data/games";
import { saveScore as saveScoreToSupabase } from "../../../../lib/supabase/scores";

declare global {
  interface Window {
    AV_ASTEROIDES?: {
      pause(): void;
      resume(): void;
      restart(): void;
      destroy(): void;
    };
    AV_TETRIS?: {
      pause(): void;
      resume(): void;
      restart(): void;
      destroy(): void;
    };
    AV_ARKANOID?: {
      pause(): void;
      resume(): void;
      restart(): void;
      destroy(): void;
    };
  }
}

export default function GamePlayer({ id, leaderboard }: { id: string; leaderboard?: ReactNode }) {
  const router = useRouter();
  const { user } = useUser();
  const game = GAMES.find((g) => g.id === id);
  const isAsteroides = id === "asteroides";
  const isTetris = id === "tetris";
  const isArkanoid = id === "arkanoid";

  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [level, setLevel] = useState(1);
  const [paused, setPaused] = useState(false);
  const [over, setOver] = useState(false);
  const [name, setName] = useState(user ? user.name : "INVITADO");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (over || paused || isAsteroides || isTetris || isArkanoid) return;
    const t = setInterval(() => setScore((s) => s + Math.floor(10 + Math.random() * 90)), 220);
    return () => clearInterval(t);
  }, [over, paused, isAsteroides, isTetris, isArkanoid]);

  useEffect(() => {
    if (isAsteroides || isTetris || isArkanoid) return;
    if (score > 0 && score % 2500 < 100) setLevel((l) => l + 1);
  }, [score, isAsteroides, isTetris, isArkanoid]);

  useEffect(() => {
    if (!isAsteroides) return;
    if (document.querySelector('script[src*="asteroides"]')) return;
    const script = document.createElement("script");
    script.src = "/games/asteroides/game.js";
    document.body.appendChild(script);
    return () => {
      window.AV_ASTEROIDES?.destroy();
      document.body.removeChild(script);
    };
  }, [isAsteroides]);

  useEffect(() => {
    if (!isTetris) return;
    if (document.querySelector('script[src*="tetris"]')) return;
    const script = document.createElement("script");
    script.src = "/games/tetris/game.js";
    document.body.appendChild(script);
    return () => {
      window.AV_TETRIS?.destroy();
      document.body.removeChild(script);
    };
  }, [isTetris]);

  useEffect(() => {
    if (!isArkanoid) return;
    if (document.querySelector('script[src*="arkanoid/game"]')) return;
    const loadScript = (src: string, onload?: () => void) => {
      const s = document.createElement("script");
      s.src = src;
      if (onload) s.onload = onload;
      document.body.appendChild(s);
      return s;
    };
    let s1: HTMLScriptElement, s2: HTMLScriptElement, s3: HTMLScriptElement;
    s1 = loadScript("/games/arkanoid/levels.js", () => {
      s2 = loadScript("/games/arkanoid/assets/spritesheet.js", () => {
        s3 = loadScript("/games/arkanoid/game.js");
      });
    });
    return () => {
      window.AV_ARKANOID?.destroy();
      [s1, s2, s3].forEach((s) => s && document.body.contains(s) && document.body.removeChild(s));
    };
  }, [isArkanoid]);

  useEffect(() => {
    if (!isAsteroides) return;
    const onGameOver = (e: Event) => {
      const ev = e as CustomEvent<{ score: number }>;
      setScore(ev.detail.score);
      setOver(true);
    };
    const onScoreUpdate = (e: Event) => {
      const ev = e as CustomEvent<{ score: number }>;
      setScore(ev.detail.score);
    };
    const onLivesUpdate = (e: Event) => {
      const ev = e as CustomEvent<{ lives: number }>;
      setLives(ev.detail.lives);
    };
    window.addEventListener("av:gameover", onGameOver);
    window.addEventListener("av:scoreupdate", onScoreUpdate);
    window.addEventListener("av:livesupdate", onLivesUpdate);
    return () => {
      window.removeEventListener("av:gameover", onGameOver);
      window.removeEventListener("av:scoreupdate", onScoreUpdate);
      window.removeEventListener("av:livesupdate", onLivesUpdate);
    };
  }, [isAsteroides]);

  useEffect(() => {
    if (!isTetris) return;
    const onGameOver = (e: Event) => {
      const ev = e as CustomEvent<{ score: number }>;
      setScore(ev.detail.score);
      setOver(true);
    };
    const onScoreUpdate = (e: Event) => {
      const ev = e as CustomEvent<{ score: number }>;
      setScore(ev.detail.score);
    };
    const onLivesUpdate = (e: Event) => {
      const ev = e as CustomEvent<{ lives: number }>;
      setLives(ev.detail.lives);
    };
    window.addEventListener("av:gameover", onGameOver);
    window.addEventListener("av:scoreupdate", onScoreUpdate);
    window.addEventListener("av:livesupdate", onLivesUpdate);
    return () => {
      window.removeEventListener("av:gameover", onGameOver);
      window.removeEventListener("av:scoreupdate", onScoreUpdate);
      window.removeEventListener("av:livesupdate", onLivesUpdate);
    };
  }, [isTetris]);

  useEffect(() => {
    if (!isArkanoid) return;
    const onGameOver = (e: Event) => {
      const ev = e as CustomEvent<{ score: number }>;
      setScore(ev.detail.score);
      setOver(true);
    };
    const onScoreUpdate = (e: Event) => {
      const ev = e as CustomEvent<{ score: number }>;
      setScore(ev.detail.score);
    };
    const onLivesUpdate = (e: Event) => {
      const ev = e as CustomEvent<{ lives: number }>;
      setLives(ev.detail.lives);
    };
    window.addEventListener("av:gameover", onGameOver);
    window.addEventListener("av:scoreupdate", onScoreUpdate);
    window.addEventListener("av:livesupdate", onLivesUpdate);
    return () => {
      window.removeEventListener("av:gameover", onGameOver);
      window.removeEventListener("av:scoreupdate", onScoreUpdate);
      window.removeEventListener("av:livesupdate", onLivesUpdate);
    };
  }, [isArkanoid]);

  const endGame = () => setOver(true);

  const restart = () => {
    setScore(0);
    setLives(3);
    setLevel(1);
    setPaused(false);
    setOver(false);
    setSaved(false);
  };

  const saveScore = () => {
    try {
      const all = JSON.parse(localStorage.getItem("av_scores") || "[]");
      all.push({ game: id, score, name, at: Date.now() });
      localStorage.setItem("av_scores", JSON.stringify(all));
    } catch {}
    saveScoreToSupabase(id, score, name).catch((e) =>
      console.error("[scores] Supabase insert failed:", e)
    );
    setSaved(true);
  };

  const togglePause = () => {
    const next = !paused;
    if (isAsteroides) {
      next ? window.AV_ASTEROIDES?.pause() : window.AV_ASTEROIDES?.resume();
    }
    if (isTetris) {
      next ? window.AV_TETRIS?.pause() : window.AV_TETRIS?.resume();
    }
    if (isArkanoid) {
      next ? window.AV_ARKANOID?.pause() : window.AV_ARKANOID?.resume();
    }
    setPaused(next);
  };

  const handleRestart = () => {
    if (isAsteroides) window.AV_ASTEROIDES?.restart();
    if (isTetris) window.AV_TETRIS?.restart();
    if (isArkanoid) window.AV_ARKANOID?.restart();
    restart();
  };

  if (!game) return null;

  return (
    <div className={leaderboard ? "av-player-layout" : undefined}>
      <div className="av-player fade-in">
        <div className="player-hud">
          <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
            <div className="hud-stat">
              <div className="l">Jugador</div>
              <div className="v" style={{ color: "var(--ink)" }}>
                {name}
              </div>
            </div>
            <div className="hud-stat">
              <div className="l">Puntuación</div>
              <div className="v">{score.toLocaleString("es-ES")}</div>
            </div>
            <div className="hud-stat lives">
              <div className="l">Vidas</div>
              <div className="v">{"♥ ".repeat(lives).trim() || "—"}</div>
            </div>
            <div className="hud-stat level">
              <div className="l">Nivel</div>
              <div className="v">{String(level).padStart(2, "0")}</div>
            </div>
          </div>
          <div className="hud-actions">
            <button className="btn yellow" tabIndex={-1} onClick={togglePause}>
              {paused ? "REANUDAR" : "PAUSA"}
            </button>
            <button className="btn magenta" tabIndex={-1} onClick={endGame}>
              FIN
            </button>
            <button className="btn ghost" tabIndex={-1} onClick={() => router.push(`/juego/${id}`)}>
              SALIR
            </button>
          </div>
        </div>

        <div className="crt">
          <div className="crt-screen">
            {isAsteroides || isTetris || isArkanoid ? (
              <canvas
                id={
                  isTetris
                    ? "av-tetris-canvas"
                    : isArkanoid
                      ? "av-arkanoid-canvas"
                      : "av-game-canvas"
                }
                width={isTetris ? 300 : 800}
                height={600}
                style={
                  isTetris
                    ? {
                        position: "absolute",
                        top: 0,
                        bottom: 0,
                        left: "50%",
                        transform: "translateX(-50%)",
                        height: "100%",
                        width: "37.5%",
                        display: "block",
                      }
                    : {
                        position: "absolute",
                        inset: 0,
                        width: "100%",
                        height: "100%",
                        display: "block",
                      }
                }
              />
            ) : (
              <div className="game-arena">
                <div className="grid-floor" />
                <div className="enemy e1" />
                <div className="enemy e2" />
                <div className="enemy e3" />
                <div className="player-ship" />
              </div>
            )}
            {paused && (
              <div className="crt-content" style={{ background: "rgba(0,0,0,0.6)", zIndex: 5 }}>
                <div>
                  <div className="pixel neon-yellow" style={{ fontSize: 22 }}>
                    EN PAUSA
                  </div>
                  <div
                    className="mono"
                    style={{
                      fontSize: 11,
                      color: "var(--ink-dim)",
                      marginTop: 10,
                      letterSpacing: "0.16em",
                    }}
                  >
                    PULSA REANUDAR PARA CONTINUAR
                  </div>
                </div>
              </div>
            )}
          </div>
          <div className="crt-bottom">
            <span className="led">SEÑAL OK</span>
            <span>{game.title} · CRT-83 · 60 HZ</span>
            <span>CARGA · 1MB</span>
          </div>
        </div>

        {over && (
          <div className="modal-bd">
            <div className="modal">
              <h2>FIN DEL JUEGO</h2>
              <div className="final-label">PUNTUACIÓN FINAL</div>
              <div className="final">{score.toLocaleString("es-ES")}</div>
              {!saved ? (
                <div className="input-row">
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value.toUpperCase().slice(0, 10))}
                    placeholder="TUS INICIALES"
                  />
                  <button className="btn yellow" onClick={saveScore}>
                    GUARDAR PUNTUACIÓN
                  </button>
                </div>
              ) : (
                <div className="toast-saved">▸ PUNTUACIÓN GUARDADA_</div>
              )}
              <div className="actions">
                <button className="btn" onClick={handleRestart}>
                  JUGAR DE NUEVO
                </button>
                <button className="btn magenta" onClick={() => router.push("/biblioteca")}>
                  VOLVER AL VAULT
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      {leaderboard && <aside className="av-player-aside">{leaderboard}</aside>}
    </div>
  );
}
