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
    b: k(" ", "Space", "▼▼"),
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
  window.dispatchEvent(new KeyboardEvent(type, { key, code, bubbles: true }));
}

const BTN: React.CSSProperties = {
  minWidth: 48,
  minHeight: 48,
  borderRadius: 999,
  background: "rgba(0,255,220,0.18)",
  border: "1px solid rgba(0,255,220,0.5)",
  color: "rgba(0,255,220,0.9)",
  fontSize: 18,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  pointerEvents: "auto",
  userSelect: "none",
  touchAction: "none",
  cursor: "pointer",
  padding: "0 8px",
};

function TouchBtn({ def }: { def: KeyDef }) {
  return (
    <button
      style={BTN}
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

export default function TouchControls({ gameId }: { gameId: string }) {
  const config = GAME_CONFIGS[gameId];
  if (!config) return null;

  const { up, down, left, right, a, b } = config;
  const hasActions = !!(a || b);

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "space-between",
        padding: "1rem",
        zIndex: 10,
      }}
    >
      {/* D-pad: [←][↑][→] / [  ][↓] */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, 48px)",
          gridAutoRows: "48px",
          gap: 4,
        }}
      >
        {left ? <TouchBtn def={left} /> : <div />}
        {up ? <TouchBtn def={up} /> : <div />}
        {right ? <TouchBtn def={right} /> : <div />}
        {down && (
          <>
            <div />
            <TouchBtn def={down} />
          </>
        )}
      </div>

      {/* Action buttons */}
      {hasActions && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-end" }}>
          {a && <TouchBtn def={a} />}
          {b && <TouchBtn def={b} />}
        </div>
      )}
    </div>
  );
}
