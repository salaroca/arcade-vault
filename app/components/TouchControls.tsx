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

function TouchBtn({ def, size = 48 }: { def: KeyDef; size?: number }) {
  const style: React.CSSProperties = {
    width: size,
    height: size,
    borderRadius: 999,
    background: "rgba(0,255,220,0.18)",
    border: "1px solid rgba(0,255,220,0.5)",
    color: "rgba(0,255,220,0.9)",
    fontSize: size > 48 ? 22 : 18,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    userSelect: "none",
    touchAction: "none",
    cursor: "pointer",
    padding: "0 8px",
    flexShrink: 0,
  };
  return (
    <button
      style={style}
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

export default function TouchControls({
  gameId,
  external = false,
}: {
  gameId: string;
  external?: boolean;
}) {
  const config = GAME_CONFIGS[gameId];
  if (!config) return null;

  const { up, down, left, right, a, b } = config;
  const hasActions = !!(a || b);
  const btnSize = external ? 56 : 48;

  const dpad = (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(3, ${btnSize}px)`,
        gridAutoRows: `${btnSize}px`,
        gap: 6,
      }}
    >
      {left ? <TouchBtn def={left} size={btnSize} /> : <div />}
      {up ? <TouchBtn def={up} size={btnSize} /> : <div />}
      {right ? <TouchBtn def={right} size={btnSize} /> : <div />}
      {down && (
        <>
          <div />
          <TouchBtn def={down} size={btnSize} />
        </>
      )}
    </div>
  );

  const actions = hasActions ? (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-end" }}>
      {a && <TouchBtn def={a} size={btnSize} />}
      {b && <TouchBtn def={b} size={btnSize} />}
    </div>
  ) : null;

  if (external) {
    return (
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "12px 16px",
          background: "rgba(5,5,7,0.95)",
          borderTop: "1px solid rgba(0,245,255,0.12)",
        }}
      >
        {dpad}
        {actions ?? <div />}
      </div>
    );
  }

  // Overlay mode (inside canvas)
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
      <div style={{ pointerEvents: "auto" }}>{dpad}</div>
      {actions && <div style={{ pointerEvents: "auto" }}>{actions}</div>}
    </div>
  );
}
