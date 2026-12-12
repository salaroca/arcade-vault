"use client";

import { useState, useEffect, useRef, useCallback, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useUser } from "../../../context/UserContext";
import { GAMES, IMPLEMENTED } from "../../../data/games";
import { saveScore as saveScoreToSupabase } from "../../../../lib/supabase/scores";
import TouchControls from "../../../components/TouchControls";

interface AVGameControls {
  pause(): void;
  resume(): void;
  restart(): void;
  destroy(): void;
}

declare global {
  interface Window {
    AV_ASTEROIDES?: AVGameControls;
    AV_TETRIS?: AVGameControls;
    AV_ARKANOID?: AVGameControls;
    AV_SERPENTINA?: AVGameControls;
  }
}

// Acceso dinámico a los controles del juego por id (window.AV_<GAMEID>)
function avControls(id: string): AVGameControls | undefined {
  return (window as unknown as Record<string, AVGameControls | undefined>)[
    `AV_${id.toUpperCase()}`
  ];
}

export default function GamePlayer({ id, leaderboard }: { id: string; leaderboard?: ReactNode }) {
  const router = useRouter();
  const { user } = useUser();
  const game = GAMES.find((g) => g.id === id);
  const implemented = IMPLEMENTED.has(id);
  const isAsteroides = id === "asteroides";
  const isTetris = id === "tetris";
  const isArkanoid = id === "arkanoid";
  const isSerpentina = id === "serpentina";

  // score/lives/level NO viven en estado React: cualquier setState re-renderizaría todo el árbol
  // (HUD, CRT, canvas, TouchControls, modal). Se actualizan por ref directo al DOM del HUD, sin
  // render. Los eventos del canvas traen valores absolutos, así que ráfagas por frame son baratas.
  const [paused, setPaused] = useState(false);
  const [over, setOver] = useState(false);
  // Nombre de invitado (editable); con sesión manda siempre el username.
  const [name, setName] = useState("INVITADO");
  const playerName = user ? user.name : name;
  const [saved, setSaved] = useState(false);
  const [skin, setSkin] = useState<"default" | "neon" | "retro">("default");
  const [isTouch, setIsTouch] = useState(false);
  const crtScreenRef = useRef<HTMLDivElement>(null);

  // Nodos del HUD mutados imperativamente (sin hijo de texto en el JSX, para que React no
  // reconcilie ni pise estos valores en los re-renders del padre).
  const scoreElRef = useRef<HTMLDivElement>(null);
  const livesElRef = useRef<HTMLDivElement>(null);
  const levelElRef = useRef<HTMLDivElement>(null);
  // Valores vivos para el modal/guardado (score) y la lógica demo de no-implementados (level).
  const scoreValueRef = useRef(0);
  const levelValueRef = useRef(1);

  const applyScore = useCallback((s: number) => {
    scoreValueRef.current = s;
    if (scoreElRef.current) scoreElRef.current.textContent = s.toLocaleString("es-ES");
  }, []);
  const applyLives = useCallback((l: number) => {
    if (livesElRef.current) livesElRef.current.textContent = "♥ ".repeat(l).trim() || "—";
  }, []);
  const applyLevel = useCallback((lv: number) => {
    levelValueRef.current = lv;
    if (levelElRef.current) levelElRef.current.textContent = String(lv).padStart(2, "0");
  }, []);

  // Valores iniciales del HUD (los eventos no se emiten al montar; asteroides/arkanoid tampoco
  // emiten av:levelupdate nunca, así que el nivel inicial debe fijarse aquí).
  useEffect(() => {
    applyScore(0);
    applyLives(3);
    applyLevel(1);
  }, [applyScore, applyLives, applyLevel]);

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

  // Demo de juegos NO implementados: incrementa score por tick y sube de nivel por umbral.
  // Escribe vía refs/DOM (no setState) para no re-renderizar en cada tick; comportamiento visual
  // idéntico al previo (cadencia 220ms, salto de nivel cada ~2500 puntos).
  useEffect(() => {
    if (over || paused || implemented) return;
    const t = setInterval(() => {
      const next = scoreValueRef.current + Math.floor(10 + Math.random() * 90);
      applyScore(next);
      if (next > 0 && next % 2500 < 100) applyLevel(levelValueRef.current + 1);
    }, 220);
    return () => clearInterval(t);
  }, [over, paused, implemented, applyScore, applyLevel]);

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
    if (!implemented) return;
    const onGameOver = (e: Event) => {
      applyScore((e as CustomEvent<{ score: number }>).detail.score);
      setOver(true);
    };
    const onScoreUpdate = (e: Event) => {
      applyScore((e as CustomEvent<{ score: number }>).detail.score);
    };
    // tetris emite av:livesupdate con detail.lives = level (no tiene vidas); el slot "Vidas" del
    // HUD muestra ese valor. Mapeo 1:1 intencional, no corregir.
    const onLivesUpdate = (e: Event) => {
      applyLives((e as CustomEvent<{ lives: number }>).detail.lives);
    };
    const onLevelUpdate = (e: Event) => {
      applyLevel((e as CustomEvent<{ level: number }>).detail.level);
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
  }, [implemented, applyScore, applyLives, applyLevel]);

  const endGame = () => {
    avControls(id)?.pause();
    setOver(true);
  };

  const restart = () => {
    applyScore(0);
    applyLives(3);
    applyLevel(1);
    setPaused(false);
    setOver(false);
    setSaved(false);
  };

  const saveScore = () => {
    const score = scoreValueRef.current;
    try {
      const all = JSON.parse(localStorage.getItem("av_scores") || "[]");
      all.push({ game: id, score, name: playerName, at: Date.now() });
      localStorage.setItem("av_scores", JSON.stringify(all));
    } catch {}
    saveScoreToSupabase(id, score, playerName, user?.id ?? null).catch((e) =>
      console.error("[scores] Supabase insert failed:", e)
    );
    setSaved(true);
  };

  const togglePause = () => {
    const next = !paused;
    const ctrl = avControls(id);
    next ? ctrl?.pause() : ctrl?.resume();
    setPaused(next);
  };

  const handleRestart = () => {
    avControls(id)?.restart();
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
                {playerName}
              </div>
            </div>
            <div className="hud-stat">
              <div className="l">Puntuación</div>
              <div className="v" ref={scoreElRef} />
            </div>
            <div className="hud-stat lives">
              <div className="l">Vidas</div>
              <div className="v" ref={livesElRef} />
            </div>
            <div className="hud-stat level">
              <div className="l">Nivel</div>
              <div className="v" ref={levelElRef} />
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
            {implemented ? (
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
              <div className="final">{scoreValueRef.current.toLocaleString("es-ES")}</div>
              {saved ? (
                <div className="toast-saved">▸ PUNTUACIÓN GUARDADA_</div>
              ) : user ? (
                <div className="input-row">
                  <input
                    value={playerName}
                    onChange={(e) => setName(e.target.value.toUpperCase().slice(0, 10))}
                    placeholder="TUS INICIALES"
                    readOnly
                  />
                  <button className="btn yellow" onClick={saveScore}>
                    GUARDAR PUNTUACIÓN
                  </button>
                </div>
              ) : (
                <div className="login-to-save">
                  <p>Inicia sesión para guardar tu puntuación</p>
                  <button className="btn yellow" onClick={() => router.push("/auth")}>
                    INICIAR SESIÓN
                  </button>
                </div>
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
