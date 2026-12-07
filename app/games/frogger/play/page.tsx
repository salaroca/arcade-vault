"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { saveScore as saveScoreToSupabase } from "../../../../lib/supabase/scores";
import TouchControls from "../../../components/TouchControls";

const FroggerGame = dynamic(() => import("../../../../components/games/FroggerGame"), {
  ssr: false,
});

export default function FroggerPlayPage() {
  const router = useRouter();

  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [level, setLevel] = useState(1);
  const [paused, setPaused] = useState(false);
  const [over, setOver] = useState(false);
  const [skin, setSkin] = useState<"default" | "neon" | "retro">("default");
  const [name, setName] = useState("INVITADO");
  const [saved, setSaved] = useState(false);
  const [gameKey, setGameKey] = useState(0);
  const [isTouch, setIsTouch] = useState(false);
  const crtScreenRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stored = localStorage.getItem("av_player_name");
    if (stored) setName(stored);
  }, []);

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

  const handleGameOver = (finalScore: number) => {
    setScore(finalScore);
    setOver(true);
  };

  const togglePause = () => setPaused((p) => !p);

  const endGame = () => {
    setPaused(true);
    setOver(true);
  };

  const playAgain = () => {
    setScore(0);
    setLives(3);
    setLevel(1);
    setPaused(false);
    setOver(false);
    setSaved(false);
    setGameKey((k) => k + 1);
  };

  const saveScore = () => {
    const finalName = name.trim() || "INVITADO";
    localStorage.setItem("av_player_name", finalName);
    saveScoreToSupabase("frogger", score, finalName).catch((e) =>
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
              onScoreChange={setScore}
              onLivesChange={setLives}
              onLevelChange={setLevel}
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
