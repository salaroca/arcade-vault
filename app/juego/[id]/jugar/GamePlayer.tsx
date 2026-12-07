"use client";

import { useState, useEffect, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useUser } from "../../../context/UserContext";
import { GAMES } from "../../../data/games";
import { saveScore as saveScoreToSupabase } from "../../../../lib/supabase/scores";
import TouchControls from "../../../components/TouchControls";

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
    AV_SERPENTINA?: {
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
  const isSerpentina = id === "serpentina";

  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [level, setLevel] = useState(1);
  const [paused, setPaused] = useState(false);
  const [over, setOver] = useState(false);
  const [name, setName] = useState(user ? user.name : "INVITADO");
  const [saved, setSaved] = useState(false);
  const [skin, setSkin] = useState<"default" | "neon" | "retro">("default");
  const [isTouch, setIsTouch] = useState(false);
  const crtScreenRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const wrapper = document.getElementById("av-skin-wrapper");
    if (!wrapper) return;
    wrapper.className = (wrapper.className.replace(/skin-\S+/, "").trim() + ` skin-${skin}`).trim();
    window.dispatchEvent(new Event("av:skinchange"));
  }, [skin]);

  useEffect(() => {
    setIsTouch(navigator.maxTouchPoints > 0);
  }, []);

  useEffect(() => {
    document.body.classList.add("game-active");
    return () => document.body.classList.remove("game-active");
  }, []);

  useEffect(() => {
    const el = crtScreenRef.current;
    if (!el || !isTouch) return;
    const prevent = (e: TouchEvent) => e.preventDefault();
    el.addEventListener("touchmove", prevent, { passive: false });
    return () => el.removeEventListener("touchmove", prevent);
  }, [isTouch]);

  useEffect(() => {
    if (over || paused || isAsteroides || isTetris || isArkanoid || isSerpentina) return;
    const t = setInterval(() => setScore((s) => s + Math.floor(10 + Math.random() * 90)), 220);
    return () => clearInterval(t);
  }, [over, paused, isAsteroides, isTetris, isArkanoid, isSerpentina]);

  useEffect(() => {
    if (isAsteroides || isTetris || isArkanoid || isSerpentina) return;
    if (score > 0 && score % 2500 < 100) setLevel((l) => l + 1);
  }, [score, isAsteroides, isTetris, isArkanoid, isSerpentina]);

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
    if (!isSerpentina) return;
    if (document.querySelector('script[src*="serpentina"]')) return;
    let aborted = false;
    const s1 = document.createElement("script");
    s1.src = "/games/serpentina/sprites.js";
    s1.onload = () => {
      if (aborted) return;
      const s2 = document.createElement("script");
      s2.src = "/games/serpentina/game.js";
      document.body.appendChild(s2);
    };
    document.body.appendChild(s1);
    return () => {
      aborted = true;
      window.AV_SERPENTINA?.destroy();
      document
        .querySelectorAll('script[src*="serpentina"]')
        .forEach((s) => document.body.removeChild(s));
    };
  }, [isSerpentina]);

  useEffect(() => {
    if (!isArkanoid) return;
    if (document.querySelector('script[src*="arkanoid/levels"]')) return;
    const loadScript = (src: string, onload?: () => void) => {
      const s = document.createElement("script");
      s.src = src;
      if (onload) s.onload = onload;
      document.body.appendChild(s);
    };
    loadScript("/games/arkanoid/levels.js", () => {
      loadScript("/games/arkanoid/assets/spritesheet.js", () => {
        loadScript("/games/arkanoid/game.js");
      });
    });
    return () => {
      window.AV_ARKANOID?.destroy();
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

  useEffect(() => {
    if (!isSerpentina) return;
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
    const onLevelUpdate = (e: Event) => {
      const ev = e as CustomEvent<{ level: number }>;
      setLevel(ev.detail.level);
    };
    window.addEventListener("av:gameover", onGameOver);
    window.addEventListener("av:scoreupdate", onScoreUpdate);
    window.addEventListener("av:livesupdate", onLivesUpdate);
    window.addEventListener("av:levelupdate", onLevelUpdate);
    return () => {
      window.removeEventListener("av:gameover", onGameOver);
      window.removeEventListener("av:scoreupdate", onScoreUpdate);
      window.removeEventListener("av:livesupdate", onLivesUpdate);
      window.removeEventListener("av:levelupdate", onLevelUpdate);
    };
  }, [isSerpentina]);

  const endGame = () => {
    window.AV_SERPENTINA?.pause();
    setOver(true);
  };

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
    if (isSerpentina) {
      next ? window.AV_SERPENTINA?.pause() : window.AV_SERPENTINA?.resume();
    }
    setPaused(next);
  };

  const handleRestart = () => {
    if (isAsteroides) window.AV_ASTEROIDES?.restart();
    if (isTetris) window.AV_TETRIS?.restart();
    if (isArkanoid) window.AV_ARKANOID?.restart();
    if (isSerpentina) window.AV_SERPENTINA?.restart();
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
            <div
              className="skin-selector"
              style={{
                display: "flex",
                gap: 6,
                alignItems: "center",
                fontFamily: "var(--pixel)",
                fontSize: 9,
              }}
            >
              {(["default", "neon", "retro"] as const).map((s) => (
                <button
                  key={s}
                  tabIndex={-1}
                  onClick={() => setSkin(s)}
                  style={{
                    padding: "8px 10px",
                    letterSpacing: "0.12em",
                    background: "transparent",
                    cursor: "pointer",
                    border: `1px solid ${skin === s ? "var(--cyan)" : "var(--line-2)"}`,
                    color: skin === s ? "var(--cyan)" : "var(--ink-dim)",
                    textShadow: skin === s ? "0 0 6px rgba(0,245,255,0.5)" : "none",
                  }}
                >
                  {s.toUpperCase()}
                </button>
              ))}
            </div>
            <div className="hud-game-btns">
              <button className="btn yellow" tabIndex={-1} onClick={togglePause}>
                {paused ? "REANUDAR" : "PAUSA"}
              </button>
              <button className="btn magenta" tabIndex={-1} onClick={endGame}>
                FIN
              </button>
              <button
                className="btn ghost"
                tabIndex={-1}
                onClick={() => router.push(`/juego/${id}`)}
              >
                SALIR
              </button>
            </div>
          </div>
        </div>

        <div className={`crt${isTetris ? " crt--portrait" : isSerpentina ? " crt--square" : ""}`}>
          <div className="crt-screen" ref={crtScreenRef}>
            {isAsteroides || isTetris || isArkanoid || isSerpentina ? (
              <div id="av-skin-wrapper" className={`av-skin-wrapper skin-${skin}`}>
                <canvas
                  id={
                    isTetris
                      ? "av-tetris-canvas"
                      : isArkanoid
                        ? "av-arkanoid-canvas"
                        : isSerpentina
                          ? "av-serpentina-canvas"
                          : "av-game-canvas"
                  }
                  width={isTetris ? 300 : isSerpentina ? 480 : 800}
                  height={isTetris ? 600 : isSerpentina ? 480 : 600}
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
                      : isSerpentina
                        ? {
                            position: "absolute",
                            top: 0,
                            bottom: 0,
                            left: "50%",
                            transform: "translateX(-50%)",
                            height: "100%",
                            width: "75%",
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
              </div>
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

        {isTouch && <TouchControls gameId={id} />}

        <div className="mobile-game-actions">
          <button className="btn yellow mga-pause" tabIndex={-1} onClick={togglePause}>
            {paused ? "▶ REANUDAR" : "⏸ PAUSA"}
          </button>
          <div className="mga-skin">
            <select
              aria-label="Skin"
              tabIndex={-1}
              value={skin}
              onChange={(e) => setSkin(e.target.value as "default" | "neon" | "retro")}
            >
              <option value="default">Default</option>
              <option value="neon">Neon</option>
              <option value="retro">Retro</option>
            </select>
            <span className="mga-skin-chevron" aria-hidden>
              ⌄
            </span>
          </div>
          <button className="btn ghost" tabIndex={-1} onClick={() => router.push(`/juego/${id}`)}>
            ← SALIR
          </button>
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
