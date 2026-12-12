"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { saveScore as saveScoreToSupabase } from "../../../../lib/supabase/scores";
import { useUser } from "../../../context/UserContext";
import TouchControls from "../../../components/TouchControls";

const FroggerGame = dynamic(() => import("../../../../components/games/FroggerGame"), {
  ssr: false,
});

export default function FroggerPlayPage() {
  const router = useRouter();
  const { user } = useUser();

  // score/lives/level NO viven en estado React: cualquier setState re-renderizaría todo el
  // árbol (CRT, canvas, TouchControls). Se actualizan por ref directo al DOM del HUD, sin render.
  const [paused, setPaused] = useState(false);
  const [over, setOver] = useState(false);
  const [skin, setSkin] = useState<"default" | "neon" | "retro">("default");
  const [name, setName] = useState("INVITADO");
  const playerName = user ? user.name : name;
  const [saved, setSaved] = useState(false);
  const [gameKey, setGameKey] = useState(0);
  const [isTouch, setIsTouch] = useState(false);
  const crtScreenRef = useRef<HTMLDivElement>(null);

  // Nodos del HUD que se mutan imperativamente (sin hijo de texto en el JSX, para que React
  // no reconcilie ni pise estos valores en los re-renders del padre).
  const scoreElRef = useRef<HTMLDivElement>(null);
  const livesElRef = useRef<HTMLDivElement>(null);
  const levelElRef = useRef<HTMLDivElement>(null);
  // Puntuación numérica viva, para el modal de game-over y el guardado en Supabase.
  const scoreValueRef = useRef(0);

  const applyScore = useCallback((s: number) => {
    scoreValueRef.current = s;
    if (scoreElRef.current) scoreElRef.current.textContent = s.toLocaleString("es-ES");
  }, []);
  const applyLives = useCallback((l: number) => {
    if (livesElRef.current) livesElRef.current.textContent = "♥ ".repeat(l).trim() || "—";
  }, []);
  const applyLevel = useCallback((lv: number) => {
    if (levelElRef.current) levelElRef.current.textContent = String(lv).padStart(2, "0");
  }, []);

  // Valores iniciales del HUD (lives no se emite al montar; score/level sí, pero evitamos el flash).
  useEffect(() => {
    applyScore(0);
    applyLives(3);
    applyLevel(1);
  }, [applyScore, applyLives, applyLevel]);

  useEffect(() => {
    if (user) return; // con sesión manda el username, no el nombre de invitado guardado
    const stored = localStorage.getItem("av_player_name");
    if (stored) setName(stored);
  }, [user]);

  useEffect(() => {
    document.body.classList.add("game-active");
    return () => document.body.classList.remove("game-active");
  }, []);

  useEffect(() => {
    setIsTouch(navigator.maxTouchPoints > 0);
  }, []);

  // Prevenir scroll de la página al arrastrar sobre la pantalla del juego (mobile).
  useEffect(() => {
    const el = crtScreenRef.current;
    if (!el || !isTouch) return;
    const prevent = (e: TouchEvent) => e.preventDefault();
    el.addEventListener("touchmove", prevent, { passive: false });
    return () => el.removeEventListener("touchmove", prevent);
  }, [isTouch]);

  const handleGameOver = useCallback(
    (finalScore: number) => {
      applyScore(finalScore);
      setOver(true);
    },
    [applyScore]
  );

  const togglePause = () => setPaused((p) => !p);

  const endGame = () => {
    setPaused(true);
    setOver(true);
  };

  const playAgain = () => {
    applyScore(0);
    applyLives(3);
    applyLevel(1);
    setPaused(false);
    setOver(false);
    setSaved(false);
    setGameKey((k) => k + 1);
  };

  const saveScore = () => {
    const finalName = playerName.trim() || "INVITADO";
    if (!user) localStorage.setItem("av_player_name", finalName);
    saveScoreToSupabase("frogger", scoreValueRef.current, finalName, user?.id ?? null).catch((e) =>
      console.error("[scores] Supabase insert failed:", e)
    );
    setSaved(true);
  };

  return (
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
            className="hud-game-btns"
            style={{ display: "flex", gap: 6, marginRight: 12 }}
            role="group"
            aria-label="Skin"
          >
            {(["default", "neon", "retro"] as const).map((s) => (
              <button
                key={s}
                tabIndex={-1}
                className={`btn ${skin === s ? "yellow" : "ghost"}`}
                onClick={() => setSkin(s)}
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
              onClick={() => router.push("/juego/frogger")}
            >
              SALIR
            </button>
          </div>
        </div>
      </div>

      <div className="crt crt--frogger">
        <div className="crt-screen" ref={crtScreenRef}>
          {!over && (
            <FroggerGame
              key={gameKey}
              paused={paused}
              skin={skin}
              onScoreChange={applyScore}
              onLivesChange={applyLives}
              onLevelChange={applyLevel}
              onGameOver={handleGameOver}
            />
          )}
          {paused && !over && (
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
          <span>FROGGER · CRT-83 · 60 HZ</span>
          <span>CARGA · 1MB</span>
        </div>
      </div>

      {isTouch && <TouchControls gameId="frogger" />}

      {/* Controles de juego para mobile: en el breakpoint ≤768px los .hud-game-btns
          del HUD se ocultan; estos los reemplazan debajo del CRT. */}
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
        <button className="btn ghost" tabIndex={-1} onClick={() => router.push("/juego/frogger")}>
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
              <button className="btn" onClick={playAgain}>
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
  );
}
