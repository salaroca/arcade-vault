"use client";

import { memo, useEffect, useRef } from "react";

// ---- Grid / zonas (0 = fila superior) -------------------------------------
const COLS = 16;
const ROWS = 14;
const CELL = 40; // px
const CANVAS_W = COLS * CELL; // 640
const CANVAS_H = ROWS * CELL; // 560

const ROW_GOALS = 0;
const ROW_RIVER_TOP = 1;
const ROW_RIVER_BOT = 6;
const ROW_SAFE_MID = 7;
const ROW_ROAD_TOP = 8;
const ROW_ROAD_BOT = 12;
const ROW_START = 13;

const JUMP_MS = 120;
// Bocas destino: 5 bocas de 2 columnas. col-izquierda de cada boca.
const GOAL_COLS = [1, 4, 7, 10, 13];
const GOAL_W = 2;
const START_COL = 7;

// Ciclo de inmersión de tortugas
const DEATH_MS = 1000; // parpadeo rojo al morir
const TURTLE_VISIBLE = 6000;
const TURTLE_SUBMERGED = 900;
const TURTLE_CYCLE = TURTLE_VISIBLE + TURTLE_SUBMERGED;

// ---------------------------------------------------------------------------
type Dir = "up" | "down" | "left" | "right";

interface Entity {
  col: number;
  width: number;
  type: "car" | "truck" | "log" | "turtle";
}

interface Lane {
  row: number;
  speed: number; // px/frame (a 60 fps)
  dir: 1 | -1;
  kind: "road" | "river";
  isTurtle: boolean;
  color: string;
  timer: number; // acumulador para el ciclo de inmersión
  entities: Entity[];
}

interface Frog {
  col: number;
  row: number;
  animating: boolean;
  animT: number;
  fromCol: number;
  fromRow: number;
  targetCol: number;
  targetRow: number;
}

export interface FroggerGameProps {
  paused: boolean;
  skin?: "default" | "neon" | "retro";
  onScoreChange: (score: number) => void;
  onLivesChange: (lives: number) => void;
  onLevelChange: (level: number) => void;
  onGameOver: (finalScore: number) => void;
}

// ---- Construcción de carriles ---------------------------------------------
function spread(count: number, width: number, seed: number): number[] {
  const gap = COLS / count;
  const out: number[] = [];
  let s = seed;
  const rand = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i < count; i++) out.push(+(i * gap + rand() * (gap - width)).toFixed(2));
  return out;
}

function buildLanes(level: number): Lane[] {
  const mul = Math.pow(1.15, level - 1);
  const lanes: Lane[] = [];

  // Carretera (filas 12..8). dir alterno, velocidades crecientes hacia arriba.
  const road: Array<[number, 1 | -1, number, Entity["type"], number, number]> = [
    // row, dir, speed, type, count, width
    [12, 1, 1.5, "car", 3, 1],
    [11, -1, 2.5, "truck", 2, 3],
    [10, 1, 2.0, "car", 3, 1],
    [9, -1, 3.0, "car", 3, 2],
    [8, 1, 4.0, "truck", 2, 2],
  ];
  road.forEach(([row, dir, speed, type, count, width], i) => {
    lanes.push({
      row,
      speed: speed * mul,
      dir,
      kind: "road",
      isTurtle: false,
      // clave de color resuelta a hex en draw según el skin activo
      color: type === "truck" ? "truck" : ["car1", "car2", "car3"][i % 3],
      timer: 0,
      entities: spread(count, width, row * 7 + 3).map((col) => ({ col, width, type })),
    });
  });

  // Río (filas 6..1). Troncos y grupos de tortugas.
  const river: Array<[number, 1 | -1, number, "log" | "turtle", number, number]> = [
    [6, -1, 1.0, "log", 2, 3],
    [5, 1, 1.5, "turtle", 3, 3],
    [4, -1, 2.0, "log", 2, 4],
    [3, 1, 1.5, "log", 3, 2],
    [2, -1, 1.0, "turtle", 3, 2],
    [1, 1, 2.5, "log", 2, 3],
  ];
  river.forEach(([row, dir, speed, type, count, width]) => {
    lanes.push({
      row,
      speed: speed * mul,
      dir,
      kind: "river",
      isTurtle: type === "turtle",
      color: type, // sin uso directo en draw; troncos/tortugas usan PAL
      // desfase inicial del ciclo para que no todas se sumerjan a la vez
      timer: type === "turtle" ? (row * 900) % TURTLE_CYCLE : 0,
      entities: spread(count, width, row * 11 + 5).map((col) => ({ col, width, type })),
    });
  });

  return lanes;
}

function roundTime(level: number): number {
  return Math.max(18000, 30000 - (level - 1) * 1500);
}

function FroggerGame({
  paused,
  skin = "default",
  onScoreChange,
  onLivesChange,
  onLevelChange,
  onGameOver,
}: FroggerGameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Props en refs para evitar cierres obsoletos dentro del rAF.
  const pausedRef = useRef(paused);
  const cb = useRef({ onScoreChange, onLivesChange, onLevelChange, onGameOver });
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);
  useEffect(() => {
    cb.current = { onScoreChange, onLivesChange, onLevelChange, onGameOver };
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // ---- Paleta por skin (leída por herencia CSS desde el canvas) ----
    const readPalette = () => {
      const s = getComputedStyle(canvas);
      const v = (name: string, fb: string) => s.getPropertyValue(name).trim() || fb;
      return {
        goalBank: v("--g-f-goal-bank", "#0b3a1e"),
        river: v("--g-f-river", "#0a1e52"),
        safe: v("--g-f-safe", "#123b1f"),
        road: v("--g-f-road", "#15161a"),
        laneLine: v("--g-f-lane-line", "rgba(255,255,255,0.25)"),
        hedge: v("--g-f-hedge", "#06250f"),
        goalSlot: v("--g-f-goal-slot", "#0f5a2c"),
        goalBorder: v("--g-f-goal-border", "#e7c84a"),
        car1: v("--g-f-car1", "#ff3b57"),
        car2: v("--g-f-car2", "#ffd23b"),
        car3: v("--g-f-car3", "#3bd4ff"),
        truck: v("--g-f-truck", "#9aa0ab"),
        truckCab: v("--g-f-truck-cab", "#5b6672"),
        log: v("--g-f-log", "#8a5a2b"),
        logRing: v("--g-f-log-ring", "rgba(60,36,14,0.6)"),
        turtle: v("--g-f-turtle", "#2fae6a"),
        turtleDark: v("--g-f-turtle-dark", "#1c6e43"),
        turtleSub: v("--g-f-turtle-sub", "rgba(120,200,160,0.4)"),
        frog: v("--g-f-frog", "#4dff5e"),
        frogLeg: v("--g-f-frog-leg", "#2ecf4a"),
        hudText: v("--g-f-hud-text", "#ffffff"),
        hudAccent: v("--g-f-hud-accent", "#ffd23b"),
      };
    };
    let PAL = readPalette();
    const onSkinChange = () => {
      PAL = readPalette();
    };
    window.addEventListener("av:skinchange", onSkinChange);

    // ---- Estado mutable del juego ----
    let level = 1;
    let score = 0;
    let lives = 3;
    let dying = false;
    let deathT = 0;
    let lastScore = -1;
    let lastLevel = -1;
    let over = false;
    let timeLeft = roundTime(level);
    let minRow = ROW_START; // fila más alta alcanzada en la ronda
    let lanes = buildLanes(level);
    const goals: boolean[] = [false, false, false, false, false];
    let pendingDir: Dir | null = null;

    const frog: Frog = {
      col: START_COL,
      row: ROW_START,
      animating: false,
      animT: 0,
      fromCol: START_COL,
      fromRow: ROW_START,
      targetCol: START_COL,
      targetRow: ROW_START,
    };

    const resetFrog = () => {
      frog.col = START_COL;
      frog.row = ROW_START;
      frog.animating = false;
      frog.animT = 0;
      minRow = ROW_START;
      timeLeft = roundTime(level);
    };

    // ---- Lógica de soporte / colisión ----
    const turtleSubmerged = (lane: Lane) => lane.timer % TURTLE_CYCLE >= TURTLE_VISIBLE;

    const checkRoadCollision = (): boolean => {
      for (const lane of lanes) {
        if (lane.kind !== "road" || lane.row !== frog.row) continue;
        for (const e of lane.entities) {
          if (frog.col + 0.5 > e.col && frog.col + 0.5 < e.col + e.width) return true;
        }
      }
      return false;
    };

    const getSupport = (): { lane: Lane; entity: Entity } | null => {
      for (const lane of lanes) {
        if (lane.kind !== "river" || lane.row !== frog.row) continue;
        if (lane.isTurtle && turtleSubmerged(lane)) return null;
        for (const e of lane.entities) {
          if (frog.col + 0.5 > e.col && frog.col + 0.5 < e.col + e.width)
            return { lane, entity: e };
        }
      }
      return null;
    };

    const killFrog = () => {
      if (dying) return;
      lives -= 1;
      cb.current.onLivesChange(lives);
      if (lives <= 0) {
        over = true;
        cb.current.onGameOver(score);
        return;
      }
      // Arranca el parpadeo rojo; la rana se congela y reaparece al acabar
      dying = true;
      deathT = 0;
      frog.animating = false;
      frog.animT = 0;
    };

    const completeRound = () => {
      score += 200;
      level += 1;
      cb.current.onLevelChange(level);
      lanes = buildLanes(level);
      for (let i = 0; i < goals.length; i++) goals[i] = false;
      resetFrog();
    };

    const reachGoal = () => {
      const col = Math.round(frog.col);
      const idx = GOAL_COLS.findIndex((g) => col >= g && col < g + GOAL_W);
      if (idx === -1 || goals[idx]) {
        killFrog();
        return;
      }
      goals[idx] = true;
      score += 50;
      score += Math.floor(timeLeft / 1000) * 10; // bonus de tiempo
      if (goals.every(Boolean)) completeRound();
      else resetFrog();
    };

    const resolveLanding = () => {
      // Puntos por avance hacia arriba (fila menor = más arriba)
      if (frog.row < minRow) {
        score += 10 * (minRow - frog.row);
        minRow = frog.row;
      }
      if (frog.row === ROW_GOALS) {
        reachGoal();
      } else if (frog.row >= ROW_RIVER_TOP && frog.row <= ROW_RIVER_BOT) {
        if (!getSupport()) killFrog(); // cae al agua
      }
    };

    // ---- Update ----
    const colsDelta = (lane: Lane, dt: number) => (lane.speed * lane.dir * (dt / 16.6667)) / CELL;

    const update = (dt: number) => {
      // Muerte: congela la rana en rojo y reaparece tras DEATH_MS
      if (dying) {
        deathT += dt;
        if (deathT >= DEATH_MS) {
          dying = false;
          resetFrog();
        }
        return;
      }

      // Entidades
      for (const lane of lanes) {
        if (lane.isTurtle) lane.timer += dt;
        const d = colsDelta(lane, dt);
        for (const e of lane.entities) {
          e.col += d;
          if (lane.dir === 1 && e.col > COLS) e.col = -e.width;
          else if (lane.dir === -1 && e.col + e.width < 0) e.col = COLS;
        }
      }

      // Rana
      if (frog.animating) {
        frog.animT += dt;
        if (frog.animT >= JUMP_MS) {
          frog.col = frog.targetCol;
          frog.row = frog.targetRow;
          frog.animating = false;
          frog.animT = 0;
          resolveLanding();
        }
      } else if (pendingDir) {
        const baseCol = Math.round(frog.col);
        let tc = baseCol;
        let tr = frog.row;
        if (pendingDir === "up") tr -= 1;
        else if (pendingDir === "down") tr += 1;
        else if (pendingDir === "left") tc -= 1;
        else if (pendingDir === "right") tc += 1;
        pendingDir = null;
        if (tr >= ROW_GOALS && tr <= ROW_START && tc >= 0 && tc <= COLS - 1) {
          frog.fromCol = frog.col;
          frog.fromRow = frog.row;
          frog.targetCol = tc;
          frog.targetRow = tr;
          frog.animating = true;
          frog.animT = 0;
        }
      }

      if (over) return;

      // Reposo en carretera: colisión
      if (!frog.animating && frog.row >= ROW_ROAD_TOP && frog.row <= ROW_ROAD_BOT) {
        if (checkRoadCollision()) killFrog();
      }

      // Reposo en río: arrastre del soporte + control de bordes
      if (!frog.animating && frog.row >= ROW_RIVER_TOP && frog.row <= ROW_RIVER_BOT) {
        const sup = getSupport();
        if (!sup) {
          killFrog();
        } else {
          frog.col += colsDelta(sup.lane, dt);
          if (frog.col < 0 || frog.col > COLS - 1) killFrog();
        }
      }

      if (over) return;

      // Temporizador de ronda
      timeLeft -= dt;
      if (timeLeft <= 0) {
        timeLeft = 0;
        killFrog();
      }

      // Sincronizar callbacks de score/level
      if (score !== lastScore) {
        lastScore = score;
        cb.current.onScoreChange(score);
      }
      if (level !== lastLevel) {
        lastLevel = level;
        cb.current.onLevelChange(level);
      }
    };

    // ---- Draw ----
    const roundRect = (x: number, y: number, w: number, h: number, r: number) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    };

    const drawCar = (x: number, w: number, y: number, color: string) => {
      ctx.fillStyle = color;
      roundRect(x + 3, y + 7, w - 6, CELL - 14, 6);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.7)";
      ctx.fillRect(x + w - 12, y + 11, 5, CELL - 22); // parabrisas
      ctx.fillStyle = "#111";
      ctx.beginPath();
      ctx.arc(x + 9, y + CELL - 6, 4, 0, Math.PI * 2);
      ctx.arc(x + w - 9, y + CELL - 6, 4, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawTruck = (x: number, w: number, y: number) => {
      ctx.fillStyle = PAL.truck;
      roundRect(x + 3, y + 6, w - 6, CELL - 12, 4);
      ctx.fill();
      ctx.fillStyle = PAL.truckCab; // cabina
      ctx.fillRect(x + w - 16, y + 6, 13, CELL - 12);
      ctx.fillStyle = "#111";
      ctx.beginPath();
      ctx.arc(x + 12, y + CELL - 5, 4, 0, Math.PI * 2);
      ctx.arc(x + w - 12, y + CELL - 5, 4, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawLog = (x: number, w: number, y: number) => {
      ctx.fillStyle = PAL.log;
      roundRect(x + 2, y + 6, w - 4, CELL - 12, 8);
      ctx.fill();
      ctx.strokeStyle = PAL.logRing;
      ctx.lineWidth = 2;
      for (let lx = x + 10; lx < x + w - 6; lx += 12) {
        ctx.beginPath();
        ctx.moveTo(lx, y + 8);
        ctx.lineTo(lx, y + CELL - 8);
        ctx.stroke();
      }
    };

    const drawTurtle = (x: number, w: number, y: number, submerged: boolean) => {
      const n = w; // una tortuga por celda de ancho
      for (let i = 0; i < n; i++) {
        const cx = x + i * CELL + CELL / 2;
        const cy = y + CELL / 2;
        ctx.beginPath();
        ctx.arc(cx, cy, CELL / 2 - 6, 0, Math.PI * 2);
        if (submerged) {
          ctx.strokeStyle = PAL.turtleSub;
          ctx.lineWidth = 2;
          ctx.stroke();
        } else {
          ctx.fillStyle = PAL.turtle;
          ctx.fill();
          ctx.strokeStyle = PAL.turtleDark;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = PAL.turtleDark;
          ctx.beginPath();
          ctx.arc(cx, cy, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const drawFrog = () => {
      let cc = frog.col;
      let cr = frog.row;
      let hop = 0;
      if (frog.animating) {
        const t = Math.min(frog.animT / JUMP_MS, 1);
        cc = frog.fromCol + (frog.targetCol - frog.fromCol) * t;
        cr = frog.fromRow + (frog.targetRow - frog.fromRow) * t;
        hop = -Math.sin(t * Math.PI) * 12;
      }
      const cx = cc * CELL + CELL / 2;
      const cy = cr * CELL + CELL / 2 + hop;
      // patas
      ctx.fillStyle = dying ? "#8a1414" : PAL.frogLeg;
      for (const [dx, dy] of [
        [-11, -9],
        [11, -9],
        [-11, 10],
        [11, 10],
      ] as const) {
        ctx.beginPath();
        ctx.arc(cx + dx, cy + dy, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      // cuerpo
      ctx.fillStyle = dying ? "#ff2a2a" : PAL.frog;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 14, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      // ojos
      for (const ex of [-6, 6]) {
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(cx + ex, cy - 7, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#111";
        ctx.beginPath();
        ctx.arc(cx + ex, cy - 7, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const draw = () => {
      // Fondos por zona
      ctx.fillStyle = PAL.goalBank; // bancal de las bocas
      ctx.fillRect(0, ROW_GOALS * CELL, CANVAS_W, CELL);
      ctx.fillStyle = PAL.river; // río
      ctx.fillRect(0, ROW_RIVER_TOP * CELL, CANVAS_W, (ROW_RIVER_BOT - ROW_RIVER_TOP + 1) * CELL);
      ctx.fillStyle = PAL.safe; // franja segura media
      ctx.fillRect(0, ROW_SAFE_MID * CELL, CANVAS_W, CELL);
      ctx.fillStyle = PAL.road; // carretera
      ctx.fillRect(0, ROW_ROAD_TOP * CELL, CANVAS_W, (ROW_ROAD_BOT - ROW_ROAD_TOP + 1) * CELL);
      ctx.fillStyle = PAL.safe; // franja de inicio
      ctx.fillRect(0, ROW_START * CELL, CANVAS_W, CELL);

      // Líneas discontinuas entre carriles de carretera
      ctx.strokeStyle = PAL.laneLine;
      ctx.setLineDash([10, 10]);
      ctx.lineWidth = 2;
      for (let r = ROW_ROAD_TOP + 1; r <= ROW_ROAD_BOT; r++) {
        ctx.beginPath();
        ctx.moveTo(0, r * CELL);
        ctx.lineTo(CANVAS_W, r * CELL);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Bocas destino + seto
      const gy = ROW_GOALS * CELL;
      ctx.fillStyle = PAL.hedge;
      ctx.fillRect(0, gy, CANVAS_W, CELL); // seto base
      for (const g of GOAL_COLS) {
        const gx = g * CELL;
        const gw = GOAL_W * CELL;
        ctx.fillStyle = PAL.goalSlot;
        roundRect(gx + 2, gy + 2, gw - 4, CELL - 4, 6);
        ctx.fill();
        ctx.strokeStyle = PAL.goalBorder;
        ctx.lineWidth = 2;
        ctx.stroke();
        const idx = GOAL_COLS.indexOf(g);
        if (goals[idx]) {
          ctx.fillStyle = PAL.frog;
          ctx.beginPath();
          ctx.ellipse(gx + gw / 2, gy + CELL / 2, 11, 9, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Entidades
      for (const lane of lanes) {
        const y = lane.row * CELL;
        const sub = lane.isTurtle && turtleSubmerged(lane);
        for (const e of lane.entities) {
          const x = e.col * CELL;
          if (e.type === "car") {
            const carColor =
              lane.color === "car1" ? PAL.car1 : lane.color === "car2" ? PAL.car2 : PAL.car3;
            drawCar(x, e.width * CELL, y, carColor);
          } else if (e.type === "truck") drawTruck(x, e.width * CELL, y);
          else if (e.type === "log") drawLog(x, e.width * CELL, y);
          else if (e.type === "turtle") drawTurtle(x, e.width, y, sub);
        }
      }

      drawFrog();

      // ---- HUD interno ----
      // barra de tiempo (fila 0, borde superior)
      const frac = Math.max(0, timeLeft / roundTime(level));
      ctx.fillStyle = frac > 0.5 ? PAL.frog : frac > 0.25 ? PAL.car2 : PAL.car1;
      ctx.fillRect(0, 0, CANVAS_W * frac, 5);

      ctx.font = "bold 15px monospace";
      ctx.textBaseline = "top";
      ctx.fillStyle = PAL.hudText;
      ctx.textAlign = "left";
      ctx.fillText(String(score).padStart(6, "0"), 8, 9);
      ctx.textAlign = "center";
      ctx.fillStyle = PAL.hudAccent;
      ctx.fillText("NIVEL " + String(level).padStart(2, "0"), CANVAS_W / 2, 9);
      // vidas como círculos-rana
      ctx.textAlign = "left";
      for (let i = 0; i < lives; i++) {
        ctx.fillStyle = PAL.frog;
        ctx.beginPath();
        ctx.arc(CANVAS_W - 14 - i * 18, 16, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    // ---- Input ----
    const keyMap: Record<string, Dir> = {
      ArrowUp: "up",
      ArrowDown: "down",
      ArrowLeft: "left",
      ArrowRight: "right",
      w: "up",
      s: "down",
      a: "left",
      d: "right",
      W: "up",
      S: "down",
      A: "left",
      D: "right",
    };
    const onKey = (e: KeyboardEvent) => {
      const dir = keyMap[e.key];
      if (!dir || over) return;
      e.preventDefault();
      if (!frog.animating) pendingDir = dir;
    };
    document.addEventListener("keydown", onKey);

    // ---- Loop ----
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(now - last, 50);
      last = now;
      if (!pausedRef.current && !over) update(dt);
      draw();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("av:skinchange", onSkinChange);
    };
  }, []);

  // Re-leer la paleta cuando cambia el skin (la clase la aplica el wrapper padre).
  useEffect(() => {
    window.dispatchEvent(new Event("av:skinchange"));
  }, [skin]);

  return (
    <div id="av-skin-wrapper" className={`skin-${skin}`}>
      <canvas
        ref={canvasRef}
        id="av-frogger-canvas"
        width={CANVAS_W}
        height={CANVAS_H}
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: "50%",
          transform: "translateX(-50%)",
          height: "100%",
          width: `${(CANVAS_W / CANVAS_H) * 100}%`,
          maxWidth: "100%",
          display: "block",
        }}
      />
    </div>
  );
}

// Memoizado: los re-renders del padre por estado no relacionado (name/saved) no re-ejecutan
// el componente. Solo re-renderiza al cambiar paused/skin, o se remonta al cambiar su `key`.
export default memo(FroggerGame);
