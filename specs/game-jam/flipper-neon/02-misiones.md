# SPEC — Integración del juego FLIPPER NEÓN en canvas con leaderboard (Variante 2: Misiones)

> **Status:** Draft
> **Depends on:** SPEC 05, SPEC 06
> **Date:** 2026-12-08
> **Objective:** Implementar un pinball con sistema de misiones y modo multiball en canvas portrait (400×700), integrándolo en la plataforma Next.js con leaderboard Supabase. Se distingue de la Variante 1 en que añade targets en fila, misiones activables y una fase de multiball.

---

## Scope

**In:**

- Añadir entrada `id: "flipper-neon"` en `app/data/games.ts` y al `Set` `IMPLEMENTED`.
- Crear `public/games/flipper-neon/game.js` desde cero con física de pinball + sistema de misiones.
- Añadir clase `.cover-flipper-neon` en `app/globals.css`.
- Modificar `app/juego/[id]/jugar/GamePlayer.tsx` para cargar el canvas cuando `id === "flipper-neon"`.
- Conectar PAUSA, game-over y restart al shell React via `window.AV_FLIPPER_NEON` y eventos custom.
- Leaderboard filtrado por `"flipper-neon"` en `/juego/flipper-neon`.

**Out of scope:**

- Controles táctiles / mobile.
- Assets externos (todo dibujado con Canvas API).
- Sonido.
- Tabla de dificultad seleccionable.

---

## Data model

```js
// Estado interno de game.js (Variante 2)
const state = {
  balls: [
    // array de bolas (1 normal, 2 en modo multiball)
    { x: 380, y: 540, vx: 0, vy: 0, r: 8, launched: false },
  ],
  leftFlipper: { angle: 0.45, targetAngle: 0.45, restAngle: 0.45, activeAngle: -0.3 },
  rightFlipper: {
    angle: Math.PI - 0.45,
    targetAngle: Math.PI - 0.45,
    restAngle: Math.PI - 0.45,
    activeAngle: Math.PI + 0.3,
  },
  bumpers: [
    { x: 130, y: 180, r: 22, lit: false, litTimer: 0, value: 150 },
    { x: 270, y: 180, r: 22, lit: false, litTimer: 0, value: 150 },
    { x: 200, y: 130, r: 25, lit: false, litTimer: 0, value: 300, isMegaBumper: true },
    { x: 110, y: 280, r: 18, lit: false, litTimer: 0, value: 150 },
    { x: 290, y: 280, r: 18, lit: false, litTimer: 0, value: 150 },
  ],
  targets: [
    // 5 targets en fila horizontal (y ≈ 350)
    { x: 80, y: 350, hit: false, r: 12 },
    { x: 130, y: 350, hit: false, r: 12 },
    { x: 200, y: 350, hit: false, r: 12 },
    { x: 270, y: 350, hit: false, r: 12 },
    { x: 320, y: 350, hit: false, r: 12 },
  ],
  missionActive: false, // true durante los 10s de misión activa
  missionTimer: 0, // frames restantes de misión (600 @ 60fps = 10s)
  scoreMultiplier: 1, // 1 ó 2 durante misión
  multiballActive: false, // true cuando hay 2 bolas en juego
  multiballCount: 0, // número de misiones completadas (activa multiball en 2)
  score: 0,
  lives: 3,
  _gameOverFired: false,
  _paused: false,
  animId: null,
};

// Constantes de dimensiones
const W = 400;
const H = 700;
const CANVAS_ID = "av-flipper-neon-canvas";
const GRAVITY = 0.25;
const BUMPER_SCORE_BASE = 150;
const TARGET_SCORE = 200;
const RAMP_SCORE = 500;
const MISSION_DURATION_FRAMES = 600; // 10s a 60fps
const FLIPPER_LEN = 70;
const FLIPPER_THICK = 10;
```

---

## Implementation plan

### Paso 1 — Entrada en `games.ts`

Añadir al array `GAMES` y al `Set` `IMPLEMENTED`:

```ts
{
  id: "flipper-neon",
  title: "FLIPPER NEÓN",
  short: "Lanza la bola de plasma y aplasta los bumpers.",
  long: "Una mesa de pinball encerrada en neón magenta. Activa los flippers con precisión para mantener la bola viva, golpear bumpers cromáticos y deslizarte por las rampas. La gravedad no perdona y cada dren te cuesta una vida.",
  cat: "ARCADE",
  cover: "cover-flipper-neon",
  color: "magenta",
  best: 0,
  plays: "0",
}
```

```ts
export const IMPLEMENTED = new Set([
  "asteroides",
  "tetris",
  "arkanoid",
  "serpentina",
  "frogger",
  "flipper-neon",
]);
```

Verificar: `grep '"flipper-neon"' app/data/games.ts` devuelve la entrada y la línea de IMPLEMENTED.

### Paso 2 — Assets públicos y cover art CSS

**2a — Directorio público:**

```bash
mkdir -p public/games/flipper-neon
```

**2b — Cover art CSS:**

Añadir la clase `.cover-flipper-neon` en `app/globals.css`, justo antes del comentario `/* ===== detail screen ===== */`:

```css
.cover-flipper-neon {
  background: radial-gradient(ellipse at 50% 70%, #1a0020 0%, #0a000f 100%);
  position: relative;
  overflow: hidden;
}
/* bumpers decorativos */
.cover-flipper-neon::before {
  content: "";
  position: absolute;
  left: 50%;
  top: 38%;
  transform: translate(-50%, -50%);
  width: 36%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: transparent;
  border: 3px solid var(--magenta);
  box-shadow:
    0 0 12px var(--magenta),
    -60px 50px 0 -4px var(--magenta),
    60px 50px 0 -4px var(--magenta);
}
/* flippers */
.cover-flipper-neon::after {
  content: "";
  position: absolute;
  bottom: 22%;
  left: 50%;
  transform: translateX(-50%);
  width: 70%;
  height: 6%;
  background: var(--magenta);
  clip-path: polygon(0 100%, 42% 0, 58% 0, 100% 100%);
  box-shadow: 0 0 10px var(--magenta);
}
```

Verificar: la card del juego en `/biblioteca` muestra el cover con color magenta.

### Paso 3 — Crear `public/games/flipper-neon/game.js`

Crear desde cero. El archivo implementa la misma física de la Variante 1 más el sistema de misiones y multiball:

**a) Canvas setup e IIFE:**

```js
(function () {
  const canvas = document.getElementById("av-flipper-neon-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const W = 400, H = 700;
  const GRAVITY = 0.25;
  const FLIPPER_LEN = 70, FLIPPER_THICK = 10;
  const MISSION_FRAMES = 600;
```

**b) Estado y reset:**

```js
let balls, leftFlipper, rightFlipper, bumpers, targets;
let score, lives, missionActive, missionTimer, scoreMultiplier;
let multiballActive, multiballCount;
let _gameOverFired = false,
  _paused = false,
  animId = null;

function makeBall(x, y) {
  return { x, y, vx: 0, vy: 0, r: 8, launched: false };
}

function initGame() {
  score = 0;
  lives = 3;
  missionActive = false;
  missionTimer = 0;
  scoreMultiplier = 1;
  multiballActive = false;
  multiballCount = 0;
  _gameOverFired = false;
  balls = [makeBall(W - 20, H - 160)];
  leftFlipper = {
    x: 90,
    y: H - 80,
    angle: 0.45,
    targetAngle: 0.45,
    restAngle: 0.45,
    activeAngle: -0.3,
  };
  rightFlipper = {
    x: W - 90,
    y: H - 80,
    angle: Math.PI - 0.45,
    targetAngle: Math.PI - 0.45,
    restAngle: Math.PI - 0.45,
    activeAngle: Math.PI + 0.3,
  };
  bumpers = [
    { x: 130, y: 180, r: 22, lit: false, litTimer: 0, value: 150, isMega: false },
    { x: 270, y: 180, r: 22, lit: false, litTimer: 0, value: 150, isMega: false },
    { x: 200, y: 130, r: 25, lit: false, litTimer: 0, value: 300, isMega: true },
    { x: 110, y: 280, r: 18, lit: false, litTimer: 0, value: 150, isMega: false },
    { x: 290, y: 280, r: 18, lit: false, litTimer: 0, value: 150, isMega: false },
  ];
  targets = [
    { x: 80, y: 350, hit: false, r: 12 },
    { x: 130, y: 350, hit: false, r: 12 },
    { x: 200, y: 350, hit: false, r: 12 },
    { x: 270, y: 350, hit: false, r: 12 },
    { x: 320, y: 350, hit: false, r: 12 },
  ];
  dispatchScore();
  dispatchLives();
}
```

**c) Sistema de misiones:**

```js
function checkMissionComplete() {
  if (targets.every((t) => t.hit)) {
    multiballCount++;
    missionActive = true;
    missionTimer = MISSION_FRAMES;
    scoreMultiplier = 2;
    // Resetear targets para próxima misión
    targets.forEach((t) => (t.hit = false));
    // Activar multiball al completar 2 misiones
    if (multiballCount >= 2 && !multiballActive) {
      multiballActive = true;
      balls.push(makeBall(W / 2, H / 2));
      balls[1].vx = 2;
      balls[1].vy = -8;
      balls[1].launched = true;
    }
  }
}

function tickMission() {
  if (!missionActive) return;
  missionTimer--;
  if (missionTimer <= 0) {
    missionActive = false;
    scoreMultiplier = 1;
  }
}
```

**d) Física de bola — idéntica a Variante 1 pero iterada sobre `balls[]`:**

```js
function updateBall(ball) {
  if (!ball.launched) return;
  ball.vy += GRAVITY;
  ball.x += ball.vx;
  ball.y += ball.vy;

  if (ball.x - ball.r < 0) {
    ball.x = ball.r;
    ball.vx *= -0.7;
  }
  if (ball.x + ball.r > W) {
    ball.x = W - ball.r;
    ball.vx *= -0.7;
  }
  if (ball.y - ball.r < 0) {
    ball.y = ball.r;
    ball.vy = Math.abs(ball.vy) * 0.75;
  }

  // Bumpers
  bumpers.forEach((b) => {
    const dx = ball.x - b.x,
      dy = ball.y - b.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < ball.r + b.r) {
      const nx = dx / dist,
        ny = dy / dist;
      const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
      ball.vx = nx * Math.max(speed, 6);
      ball.vy = ny * Math.max(speed, 6);
      ball.x = b.x + (ball.r + b.r + 1) * nx;
      ball.y = b.y + (ball.r + b.r + 1) * ny;
      b.lit = true;
      b.litTimer = 15;
      const pts = b.value * scoreMultiplier;
      score += pts;
      dispatchScore();
    }
    if (b.litTimer > 0) b.litTimer--;
    else b.lit = false;
  });

  // Targets
  targets.forEach((t) => {
    if (t.hit) return;
    const dx = ball.x - t.x,
      dy = ball.y - t.y;
    if (Math.sqrt(dx * dx + dy * dy) < ball.r + t.r) {
      t.hit = true;
      score += 200 * scoreMultiplier;
      dispatchScore();
      checkMissionComplete();
      // Rebotar la bola
      ball.vy = -Math.abs(ball.vy);
    }
  });

  // Rampas laterales
  if (ball.x < 50 && ball.y > 100 && ball.y < 400) {
    ball.vx = Math.abs(ball.vx) * 1.1;
    score += 500 * scoreMultiplier;
    dispatchScore();
  }
  if (ball.x > W - 50 && ball.y > 100 && ball.y < 400) {
    ball.vx = -Math.abs(ball.vx) * 1.1;
    score += 500 * scoreMultiplier;
    dispatchScore();
  }

  // Flippers
  collideFlipper(ball, leftFlipper);
  collideFlipper(ball, rightFlipper);
}

function collideFlipper(ball, fl) {
  const cos = Math.cos(fl.angle),
    sin = Math.sin(fl.angle);
  const ex = fl.x + FLIPPER_LEN * cos,
    ey = fl.y + FLIPPER_LEN * sin;
  const dx = ex - fl.x,
    dy = ey - fl.y;
  const len2 = dx * dx + dy * dy;
  const t = Math.max(0, Math.min(1, ((ball.x - fl.x) * dx + (ball.y - fl.y) * dy) / len2));
  const cx = fl.x + t * dx,
    cy = fl.y + t * dy;
  const bx = ball.x - cx,
    by = ball.y - cy;
  const dist = Math.sqrt(bx * bx + by * by);
  if (dist < ball.r + FLIPPER_THICK / 2) {
    const nx = bx / dist,
      ny = by / dist;
    const dot = ball.vx * nx + ball.vy * ny;
    ball.vx -= 2 * dot * nx;
    ball.vy -= 2 * dot * ny;
    const boost = fl.targetAngle !== fl.restAngle ? 2.5 : 1;
    ball.vy *= -Math.abs(ball.vy) > 2 ? boost : 1;
    ball.x = cx + (ball.r + FLIPPER_THICK / 2 + 1) * nx;
    ball.y = cy + (ball.r + FLIPPER_THICK / 2 + 1) * ny;
  }
}
```

**e) Gestión del dren con multiball:**

```js
function handleDrain(idx) {
  balls.splice(idx, 1);
  if (multiballActive && balls.length >= 1) {
    // Todavía hay bolas — no perder vida
    return;
  }
  // Última bola perdida
  multiballActive = false;
  lives--;
  dispatchLives();
  if (lives <= 0) {
    if (!_gameOverFired) {
      _gameOverFired = true;
      window.dispatchEvent(new CustomEvent("av:gameover", { detail: { score } }));
    }
  } else {
    balls = [makeBall(W - 20, H - 160)];
  }
}
```

**f) Render con overlays de misión:**

```js
function draw() {
  ctx.fillStyle = "#0a000f";
  ctx.fillRect(0, 0, W, H);

  // Paredes y rampas
  ctx.strokeStyle = "rgba(255,0,255,0.3)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, H);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(W, 0);
  ctx.lineTo(W, H);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,0,255,0.5)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 100);
  ctx.lineTo(50, 400);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(W, 100);
  ctx.lineTo(W - 50, 400);
  ctx.stroke();

  // Bumpers
  bumpers.forEach((b) => {
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fillStyle = b.lit ? (b.isMega ? "#ffff00" : "#ff00ff") : "#330033";
    ctx.fill();
    ctx.strokeStyle = b.lit ? "#fff" : b.isMega ? "#ffff00" : "#ff00ff";
    ctx.lineWidth = b.isMega ? 3 : 2;
    if (b.lit) {
      ctx.shadowBlur = 20;
      ctx.shadowColor = b.isMega ? "#ffff00" : "#ff00ff";
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
  });

  // Targets
  targets.forEach((t) => {
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fillStyle = t.hit ? "#003300" : "#00ff88";
    ctx.fill();
    ctx.strokeStyle = t.hit ? "#004400" : "#00ffaa";
    ctx.lineWidth = 2;
    ctx.stroke();
  });

  // Banner de misión activa
  if (missionActive) {
    const alpha = Math.min(1, missionTimer / 60);
    ctx.fillStyle = `rgba(255,255,0,${alpha * 0.15})`;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = `rgba(255,255,0,${alpha})`;
    ctx.font = "bold 16px monospace";
    ctx.textAlign = "center";
    ctx.fillText(`✦ MISIÓN x2 — ${Math.ceil(missionTimer / 60)}s ✦`, W / 2, 60);
  }

  // Banner de multiball
  if (multiballActive) {
    ctx.fillStyle = "rgba(255,100,0,0.7)";
    ctx.font = "bold 14px monospace";
    ctx.textAlign = "center";
    ctx.fillText("⚡ MULTIBALL ⚡", W / 2, 80);
  }

  // Flippers
  function drawFlipper(fl) {
    ctx.save();
    ctx.translate(fl.x, fl.y);
    ctx.rotate(fl.angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(FLIPPER_LEN, 0);
    ctx.lineWidth = FLIPPER_THICK;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#ff00ff";
    ctx.shadowBlur = 10;
    ctx.shadowColor = "#ff00ff";
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.restore();
  }
  drawFlipper(leftFlipper);
  drawFlipper(rightFlipper);

  // Bolas
  balls.forEach((ball) => {
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.shadowBlur = 14;
    ctx.shadowColor = "#ff88ff";
    ctx.fill();
    ctx.shadowBlur = 0;
    if (!ball.launched) {
      ctx.fillStyle = "rgba(255,0,255,0.7)";
      ctx.font = "14px monospace";
      ctx.textAlign = "center";
      ctx.fillText("ESPACIO para lanzar", W / 2, H / 2);
    }
  });
}
```

**g) Controles, loop, dispatchers y API:**

```js
  function onKeyDown(e) {
    if (e.code === "KeyZ"  || e.code === "ArrowLeft")  leftFlipper.targetAngle  = leftFlipper.activeAngle;
    if (e.code === "KeyX"  || e.code === "ArrowRight") rightFlipper.targetAngle = rightFlipper.activeAngle;
    if (e.code === "Space" && balls.some(b => !b.launched)) {
      balls.forEach(b => { if (!b.launched) { b.launched = true; b.vx = -1.5; b.vy = -10; } });
    }
  }
  function onKeyUp(e) {
    if (e.code === "KeyZ"  || e.code === "ArrowLeft")  leftFlipper.targetAngle  = leftFlipper.restAngle;
    if (e.code === "KeyX"  || e.code === "ArrowRight") rightFlipper.targetAngle = rightFlipper.restAngle;
  }
  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("keyup",   onKeyUp);

  function lerp(a, b, t) { return a + (b - a) * t; }

  function loop() {
    if (!_paused) {
      leftFlipper.angle  = lerp(leftFlipper.angle,  leftFlipper.targetAngle,  0.3);
      rightFlipper.angle = lerp(rightFlipper.angle, rightFlipper.targetAngle, 0.3);
      tickMission();
      for (let i = balls.length - 1; i >= 0; i--) {
        updateBall(balls[i]);
        if (balls[i] && balls[i].y - balls[i].r > H - 10) handleDrain(i);
      }
    }
    draw();
    animId = requestAnimationFrame(loop);
  }

  function dispatchScore() {
    window.dispatchEvent(new CustomEvent("av:scoreupdate", { detail: { score } }));
  }
  function dispatchLives() {
    window.dispatchEvent(new CustomEvent("av:livesupdate", { detail: { lives } }));
  }

  window.AV_FLIPPER_NEON = {
    pause()   { _paused = true; },
    resume()  { _paused = false; },
    restart() {
      _gameOverFired = false;
      initGame();
    },
    destroy() {
      cancelAnimationFrame(animId);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("keyup",   onKeyUp);
    },
  };

  initGame();
  loop();
})();
```

Verificar: `node --check public/games/flipper-neon/game.js` sin errores de sintaxis.

### Paso 4 — Declaración de tipo global en `GamePlayer.tsx`

Añadir al bloque `declare global`:

```ts
AV_FLIPPER_NEON?: {
  pause(): void;
  resume(): void;
  restart(): void;
  destroy(): void;
};
```

### Paso 5 — Rama condicional en `GamePlayer.tsx`

Exactamente el mismo conjunto de subpasos 5a–5g que en la Variante 1. Ver Variante 1, Paso 5, para el código completo. Las dimensiones del canvas y el estilo de posicionamiento son idénticos (400×700, `width: 34.3%`, centrado).

- **5a** `const isFlipperNeon = id === "flipper-neon";`
- **5b** `useEffect` de carga de script (guard con `script[src*="flipper-neon"]`).
- **5c** `useEffect` de eventos (`av:gameover`, `av:scoreupdate`, `av:livesupdate`).
- **5d** Rama en `togglePause`: `if (isFlipperNeon) { next ? window.AV_FLIPPER_NEON?.pause() : window.AV_FLIPPER_NEON?.resume(); }`
- **5e** Rama en `handleRestart`: `if (isFlipperNeon) window.AV_FLIPPER_NEON?.restart();`
- **5f** Canvas JSX: 400×700, `width: 34.3%`, portrait centrado en CRT.
- **5g** `isFlipperNeon` en las condiciones que frenan el ticker de score y el cálculo de nivel.

Verificar: `tsc --noEmit` sin errores.

### Paso 6 — Tabla `scores` en Supabase

La tabla `scores` ya existe (SPEC 06). Insertar el registro:

```sql
INSERT INTO games (id, title)
VALUES ('flipper-neon', 'FLIPPER NEÓN')
ON CONFLICT (id) DO NOTHING;
```

Verificar: `SELECT * FROM games WHERE id = 'flipper-neon'` devuelve la fila.

### Paso 7 — Smoke test

1. Arrancar `next dev`.
2. Navegar a `/biblioteca` — verificar card FLIPPER NEÓN con cover magenta.
3. Navegar a `/juego/flipper-neon/jugar`.
4. Verificar canvas portrait centrado con bumpers, targets y flippers visibles.
5. Lanzar la bola con `Espacio`.
6. Mover flippers con `Z`/`X` o flechas.
7. Golpear los 5 targets — verificar que se activa el banner "MISIÓN x2".
8. Verificar que el score multiplica ×2 durante la misión.
9. Completar 2 misiones — verificar que se activa el banner "MULTIBALL" y aparece una segunda bola.
10. PAUSA congela el loop; REANUDAR lo restaura.
11. Perder las 3 vidas — modal React con puntuación real.
12. "GUARDAR PUNTUACIÓN" persiste en `localStorage.av_scores` y en Supabase `scores`.
13. "JUGAR DE NUEVO" reinicia sin recargar la página.
14. Leaderboard lateral filtrado por `"flipper-neon"`.
15. Juegos `asteroides`, `tetris`, `arkanoid`, `serpentina` y `frogger` sin regresiones.

---

## Acceptance criteria

- [ ] `GAMES.find(g => g.id === "flipper-neon")` existe en `games.ts`.
- [ ] `"flipper-neon"` está en el `Set` `IMPLEMENTED` en `games.ts`.
- [ ] `public/games/flipper-neon/game.js` accesible en `GET /games/flipper-neon/game.js`.
- [ ] `window.AV_FLIPPER_NEON.pause/resume/restart/destroy` definidos cuando el juego está cargado.
- [ ] El canvas `av-flipper-neon-canvas` (400×700) aparece centrado en el frame CRT con `width: 34.3%`.
- [ ] La bola se lanza con `Espacio` y cae por gravedad.
- [ ] Los flippers responden a `Z` / flecha-izquierda y `X` / flecha-derecha.
- [ ] Los bumpers se iluminan al ser golpeados y suman puntos via `av:scoreupdate`.
- [ ] Los 5 targets se golpean individualmente; al completar la fila se activa la misión x2 y se reinician los targets.
- [ ] El megabumper central aparece en color amarillo y vale el doble.
- [ ] Durante una misión activa, se muestra el banner "MISIÓN x2" con cuenta regresiva de 10s.
- [ ] Al completar 2 misiones, se activa el modo multiball con 2 bolas simultáneas.
- [ ] En modo multiball, perder una bola no consume una vida si queda al menos otra en juego.
- [ ] PAUSA congela el loop; REANUDAR lo restaura.
- [ ] Al perder las 3 vidas, el modal React aparece con la puntuación del evento `av:gameover`.
- [ ] "GUARDAR PUNTUACIÓN" persiste en `localStorage.av_scores` y en Supabase `scores`.
- [ ] "JUGAR DE NUEVO" llama a `restart()` sin recargar la página.
- [ ] El leaderboard lateral muestra puntuaciones filtradas por `"flipper-neon"`.
- [ ] El resto de juegos implementados no presentan regresiones.
- [ ] `tsc --noEmit` no produce errores.
- [ ] `node --check public/games/flipper-neon/game.js` sin errores de sintaxis.

---

## Decisions

- **Sí: `public/` + `<script>` dinámico.** El juego usa globals y un IIFE autoejecutable; convertirlo a ESM requeriría un bundler. Mismo motivo que SPEC 05, 07, 08, 09.
- **Sí: canvas portrait 400×700.** Pinball es un juego vertical por naturaleza. Centrado dentro del CRT 4:3 con `height: 100%` y `width: 34.3%`.
- **Sí: array `balls[]` en lugar de bola única.** Permite multiball con lógica aditiva sin refactorizar el bucle de física.
- **Sí: misiones por targets en fila.** Mecánica clásica de pinball (drop targets / stand-up targets) que da profundidad estratégica: el jugador tiene un objetivo secundario además de sobrevivir.
- **Sí: multiball activado por 2 misiones.** Umbral razonablemente difícil de alcanzar (requiere habilidad) pero recompensante; añade espectacularidad sin cambiar la física base.
- **Sí: multiplicador ×2 durante misión (duración limitada).** Fomenta el juego ofensivo y la gestión del tiempo; el multiplicador temporal es estándar en pinball digital.
- **Sí: reutilizar tabla `scores` existente.** Campo `game = "flipper-neon"` para filtrar.
- **Sí: `av:livesupdate` reporta vidas restantes.** El slot "vidas" del HUD React muestra las bolas disponibles.
- **No: sonido.** No hay assets de audio disponibles.

---

## Identified risks

| Riesgo                                                   | Mitigación                                                                                                                          |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Colisión bola–flipper inestable (ball clipping)          | Corrección de posición post-colisión en `collideFlipper`. Ver Paso 3d.                                                              |
| Loop `balls[]` modificado durante iteración              | Iterar de mayor a menor índice (`for (let i = balls.length-1; i >= 0; i--)`) al llamar `handleDrain`.                               |
| Score disparado con multiball x2 misión simultáneos      | El multiplicador es de ×2 máximo; con 2 bolas, el ratio de puntos/segundo ×2 es parte del diseño (el jugador lo gana jugando bien). |
| `keydown` duplicado en HMR                               | Guard `document.querySelector('script[src*="flipper-neon"]')` en el `useEffect` de carga; `destroy()` limpia los listeners.         |
| Canvas portrait desbordando el CRT                       | El CRT tiene `overflow: hidden`; `width: 34.3%` + `height: 100%` garantiza que no desborde horizontalmente.                         |
| Megabumper color amarillo confundible con targets verdes | El megabumper es circular grande con borde amarillo; los targets son más pequeños y de color verde. Estética clara diferenciación.  |

---

## What is not in this spec

- Controles táctiles.
- Kickback lateral (guardia que devuelve la bola desde los drens laterales).
- Tabla de puntuaciones por número de misiones completadas.
- Más de 2 bolas en multiball.
- Tercera misión que active un "ultra-multiball" (3 bolas).
- Sonido.
- Tabla de dificultad (velocidad de bola inicial configurable).

Cada uno, si llega, va en su propio spec.
