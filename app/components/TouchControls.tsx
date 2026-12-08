"use client";

import { memo } from "react";

type KeyDef = { key: string; code: string; label: string };

type GameConfig = {
  up: KeyDef | null;
  down: KeyDef | null;
  left: KeyDef | null;
  right: KeyDef | null;
  a: KeyDef | null;
  b: KeyDef | null;
};

const k = (key: string, code: string, label: string): KeyDef => ({ key, code, label });

const GAME_CONFIGS: Record<string, GameConfig> = {
  asteroides: {
    up: k("ArrowUp", "ArrowUp", "↑"),
    down: null,
    left: k("ArrowLeft", "ArrowLeft", "←"),
    right: k("ArrowRight", "ArrowRight", "→"),
    a: k(" ", "Space", "⚡"),
    b: null,
  },
  tetris: {
    up: null,
    down: k("ArrowDown", "ArrowDown", "↓"),
    left: k("ArrowLeft", "ArrowLeft", "←"),
    right: k("ArrowRight", "ArrowRight", "→"),
    a: k("ArrowUp", "ArrowUp", "ROT"),
    b: k(" ", "Space", "▼"),
  },
  arkanoid: {
    up: null,
    down: null,
    left: k("ArrowLeft", "ArrowLeft", "←"),
    right: k("ArrowRight", "ArrowRight", "→"),
    a: null,
    b: null,
  },
  serpentina: {
    up: k("ArrowUp", "ArrowUp", "↑"),
    down: k("ArrowDown", "ArrowDown", "↓"),
    left: k("ArrowLeft", "ArrowLeft", "←"),
    right: k("ArrowRight", "ArrowRight", "→"),
    a: null,
    b: null,
  },
  frogger: {
    up: k("ArrowUp", "ArrowUp", "↑"),
    down: k("ArrowDown", "ArrowDown", "↓"),
    left: k("ArrowLeft", "ArrowLeft", "←"),
    right: k("ArrowRight", "ArrowRight", "→"),
    a: null,
    b: null,
  },
};

function fireKey(key: string, code: string, type: "keydown" | "keyup") {
  document.dispatchEvent(new KeyboardEvent(type, { key, code, bubbles: true }));
}

type Dir = "up" | "right" | "down" | "left";

const ARROW_PATHS: Record<Dir, string> = {
  up: "M12 4 L20 16 L4 16 Z",
  right: "M8 4 L20 12 L8 20 Z",
  down: "M4 8 L20 8 L12 20 Z",
  left: "M16 4 L16 20 L4 12 Z",
};

function DpadBtn({ def, dir }: { def: KeyDef | null; dir: Dir }) {
  const arrow = (
    <svg className="dp-arrow" viewBox="0 0 24 24" aria-hidden="true">
      <path d={ARROW_PATHS[dir]} fill="currentColor" />
    </svg>
  );

  if (!def) {
    return (
      <button
        className={`dp dp-${dir} dp-disabled`}
        tabIndex={-1}
        disabled
        aria-disabled="true"
        aria-label={dir}
      >
        {arrow}
      </button>
    );
  }

  return (
    <button
      className={`dp dp-${dir}`}
      tabIndex={-1}
      aria-label={dir}
      onTouchStart={(e) => {
        e.preventDefault();
        fireKey(def.key, def.code, "keydown");
      }}
      onTouchEnd={() => fireKey(def.key, def.code, "keyup")}
      onTouchCancel={() => fireKey(def.key, def.code, "keyup")}
    >
      {arrow}
    </button>
  );
}

function ActionBtn({ def, letter, variant }: { def: KeyDef; letter: string; variant: "a" | "b" }) {
  return (
    <button
      className={`ab ab-${variant}`}
      tabIndex={-1}
      aria-label={letter}
      onTouchStart={(e) => {
        e.preventDefault();
        fireKey(def.key, def.code, "keydown");
      }}
      onTouchEnd={() => fireKey(def.key, def.code, "keyup")}
      onTouchCancel={() => fireKey(def.key, def.code, "keyup")}
    >
      <span className="ab-ring" aria-hidden="true" />
      <span className="ab-letter">{letter}</span>
    </button>
  );
}

function TouchControls({ gameId }: { gameId: string; external?: boolean }) {
  const config = GAME_CONFIGS[gameId];
  if (!config) return null;

  const { up, down, left, right, a, b } = config;

  return (
    <div className="gp" role="group" aria-label="Gamepad">
      <div className="gp-body">
        <div className="gp-col gp-col-left">
          <div className="gp-dpad" aria-label="D-pad">
            <DpadBtn def={up} dir="up" />
            <DpadBtn def={right} dir="right" />
            <DpadBtn def={down} dir="down" />
            <DpadBtn def={left} dir="left" />
            <div className="dp-hub" aria-hidden="true">
              <span className="dp-hub-gem" />
            </div>
          </div>
        </div>
        <div className="gp-col gp-col-right">
          <div className="gp-actions">
            {b && <ActionBtn def={b} letter="B" variant="b" />}
            {a && <ActionBtn def={a} letter="A" variant="a" />}
          </div>
        </div>
      </div>
    </div>
  );
}

// gameId es un string estable durante la sesión de juego → memo hace bail-out limpio cuando el
// padre (GamePlayer) re-renderiza por paused/skin/name.
export default memo(TouchControls);
