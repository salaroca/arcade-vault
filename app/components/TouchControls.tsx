"use client";

import React from "react";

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
};

function fireKey(key: string, code: string, type: "keydown" | "keyup") {
  document.dispatchEvent(new KeyboardEvent(type, { key, code, bubbles: true }));
}

function PadBtn({ def, className }: { def: KeyDef; className: string }) {
  return (
    <button
      className={className}
      tabIndex={-1}
      onTouchStart={(e) => {
        e.preventDefault();
        fireKey(def.key, def.code, "keydown");
      }}
      onTouchEnd={() => fireKey(def.key, def.code, "keyup")}
      onTouchCancel={() => fireKey(def.key, def.code, "keyup")}
    >
      {def.label}
    </button>
  );
}

export default function TouchControls({ gameId }: { gameId: string; external?: boolean }) {
  const config = GAME_CONFIGS[gameId];
  if (!config) return null;

  const { up, down, left, right, a, b } = config;
  const cell = (def: KeyDef | null) =>
    def ? <PadBtn def={def} className="dpad-btn" /> : <span className="dpad-gap" />;

  return (
    <div className="touch-pad">
      <div className="dpad">
        <span className="dpad-gap" />
        {cell(up)}
        <span className="dpad-gap" />
        {cell(left)}
        <span className="dpad-gap" />
        {cell(right)}
        <span className="dpad-gap" />
        {cell(down)}
        <span className="dpad-gap" />
      </div>

      <div className="action-btns">
        {b && <PadBtn def={b} className="action-btn action-b" />}
        {a && <PadBtn def={a} className="action-btn action-a" />}
      </div>
    </div>
  );
}
