# SPEC — Integración del juego FLIPPER NEÓN en canvas con leaderboard (Variante 1: Clásico)

> **Status:** Draft
> **Depends on:** SPEC 05, SPEC 06
> **Date:** 2026-12-08
> **Objective:** Implementar un pinball clásico en canvas portrait (400×700) con dos flippers inferiores, cinco bumpers circulares, dos rampas laterales y tres vidas, integrándolo en la plataforma Next.js con leaderboard Supabase.

---

## Scope

**In:**

- Añadir entrada `id: "flipper-neon"` en `app/data/games.ts` y al `Set` `IMPLEMENTED`.
- Crear `public/games/flipper-neon/game.js` desde cero con física de pinball (gravedad, rebote elástico).
- Añadir clase `.cover-flipper-neon` en `app/globals.css` (gradiente magenta oscuro + círculos CSS que evocan bumpers).
- Modificar `app/juego/[id]/jugar/GamePlayer.tsx` para cargar el canvas cuando `id === "flipper-neon"`.
- Conectar PAUSA, game-over y restart al shell React via `window.AV_FLIPPER_NEON` y eventos custom.
- Leaderboard filtrado por `"flipper-neon"` en `/juego/flipper-neon`.

**Out of scope:**

- Controles táctiles / mobile.
- Tabla de misiones o targets en fila (ver Variante 2).
- Modo multiball.
- Assets externos (todo dibujado con Canvas API).
- Sonido.
- Tabla de niveles (es un único tablero infinito con dificultad creciente por velocidad).

---

## Data model

```js
// Estado interno de game.js
const state = {
  ball: { x: 200, y: 580, vx: 0, vy: 0, r: 8, launched: false },
  leftFlipper: { angle: 0.5, pressed: false }, // ángulo en rad desde eje horizontal
  rightFlipper: { angle: Math.PI - 0.5, pressed: false },
  bumpers: [
    { x: 130, y: 200, r: 22, lit: false, litTimer: 0 },
    { x: 270, y: 200, r: 22, lit: false, litTimer: 0 },
    { x: 200, y: 150, r: 22, lit: false, litTimer: 0 },
    { x: 110, y: 290, r: 18, lit: false, litTimer: 0 },
    { x: 290, y: 290, r: 18, lit: false, litTimer: 0 },
  ],
  leftRamp: { active: false }, // zona de puntuación lateral izquierda
  rightRamp: { active: false }, // zona de puntuación lateral derecha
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
const GRAVITY = 0.25; // px/frame²
const BUMPER_SCORE = 150; // puntos por golpe de bumper
const RAMP_SCORE = 500; // puntos por ramp
const FLIPPER_LEN = 70; // px de longitud de cada flipper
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

Verificar: el directorio existe (el `game.js` se creará en el Paso 3).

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

Crear desde cero. El archivo debe implementar:

**a) Canvas setup:**

```js
(function () {
  const canvas = document.getElementById("av-flipper-neon-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  const W = 400, H = 700;
  const GRAVITY = 0.25;
  const FLIPPER_LEN = 70;
  const FLIPPER_THICK = 10;
  const BUMPER_SCORE = 150;
  const RAMP_SCORE = 500;
  const DRAIN_Y = H - 10;
```

**b) Estado inicial y función de reset:**

```js
let ball, leftFlipper, rightFlipper, bumpers, score, lives;
let _gameOverFired = false;
let _paused = false;
let animId = null;

function resetBall() {
  ball = { x: W - 20, y: H - 160, vx: 0, vy: 0, r: 8, launched: false };
}

function initGame() {
  score = 0;
  lives = 3;
  _gameOverFired = false;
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
    { x: 130, y: 200, r: 22, lit: false, litTimer: 0 },
    { x: 270, y: 200, r: 22, lit: false, litTimer: 0 },
    { x: 200, y: 150, r: 22, lit: false, litTimer: 0 },
    { x: 110, y: 300, r: 18, lit: false, litTimer: 0 },
    { x: 290, y: 300, r: 18, lit: false, litTimer: 0 },
  ];
  resetBall();
  dispatchLives();
  dispatchScore();
}
```

**c) Física de la bola — gravedad, colisiones con paredes, bumpers y flippers:**

```js
function updateBall() {
  if (!ball.launched) return;

  ball.vy += GRAVITY;
  ball.x += ball.vx;
  ball.y += ball.vy;

  // Paredes laterales
  if (ball.x - ball.r < 0) {
    ball.x = ball.r;
    ball.vx *= -0.7;
  }
  if (ball.x + ball.r > W) {
    ball.x = W - ball.r;
    ball.vx *= -0.7;
  }
  // Pared superior
  if (ball.y - ball.r < 0) {
    ball.y = ball.r;
    ball.vy = Math.abs(ball.vy) * 0.75;
  }

  // Colisión con bumpers
  bumpers.forEach((b) => {
    const dx = ball.x - b.x;
    const dy = ball.y - b.y;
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
      score += BUMPER_SCORE;
      dispatchScore();
    }
    if (b.litTimer > 0) b.litTimer--;
    else b.lit = false;
  });

  // Rampas laterales (zona triangular izquierda 0–50px ancho, derecha W-50–W)
  if (ball.x < 50 && ball.y > 100 && ball.y < 400) {
    ball.vx = Math.abs(ball.vx) * 1.1;
    score += RAMP_SCORE;
    dispatchScore();
  }
  if (ball.x > W - 50 && ball.y > 100 && ball.y < 400) {
    ball.vx = -Math.abs(ball.vx) * 1.1;
    score += RAMP_SCORE;
    dispatchScore();
  }

  // Colisión con flippers
  collideFlipper(leftFlipper, false);
  collideFlipper(rightFlipper, true);

  // Dren — bola cae por debajo
  if (ball.y - ball.r > DRAIN_Y) {
    lives--;
    dispatchLives();
    if (lives <= 0) {
      if (!_gameOverFired) {
        _gameOverFired = true;
        window.dispatchEvent(new CustomEvent("av:gameover", { detail: { score } }));
      }
    } else {
      resetBall();
    }
  }
}

function collideFlipper(fl, isRight) {
  // Aproximación: el flipper es un segmento. Calculamos el punto más cercano
  // al centro de la bola sobre el segmento.
  const cos = Math.cos(fl.angle);
  const sin = Math.sin(fl.angle);
  const ex = fl.x + FLIPPER_LEN * cos;
  const ey = fl.y + FLIPPER_LEN * sin;
  const dx = ex - fl.x,
    dy = ey - fl.y;
  const len2 = dx * dx + dy * dy;
  const t = Math.max(0, Math.min(1, ((ball.x - fl.x) * dx + (ball.y - fl.y) * dy) / len2));
  const cx = fl.x + t * dx;
  const cy = fl.y + t * dy;
  const bx = ball.x - cx;
  const by = ball.y - cy;
  const dist = Math.sqrt(bx * bx + by * by);
  if (dist < ball.r + FLIPPER_THICK / 2) {
    const nx = bx / dist,
      ny = by / dist;
    const dot = ball.vx * nx + ball.vy * ny;
    ball.vx -= 2 * dot * nx;
    ball.vy -= 2 * dot * ny;
    // Añadir boost al flipper si está activo
    const boost = fl.targetAngle !== fl.restAngle ? 2.5 : 1;
    ball.vy *= -Math.abs(ball.vy) > 2 ? boost : 1;
    ball.x = cx + (ball.r + FLIPPER_THICK / 2 + 1) * nx;
    ball.y = cy + (ball.r + FLIPPER_THICK / 2 + 1) * ny;
  }
}
```

**d) Render:**

```js
function draw() {
  ctx.fillStyle = "#0a000f";
  ctx.fillRect(0, 0, W, H);

  // Paredes laterales (guías)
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

  // Rampas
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
    ctx.fillStyle = b.lit ? "#ff00ff" : "#330033";
    ctx.fill();
    ctx.strokeStyle = b.lit ? "#fff" : "#ff00ff";
    ctx.lineWidth = 2;
    ctx.stroke();
    if (b.lit) {
      ctx.shadowBlur = 20;
      ctx.shadowColor = "#ff00ff";
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
  });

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

  // Bola
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.shadowBlur = 14;
  ctx.shadowColor = "#ff88ff";
  ctx.fill();
  ctx.shadowBlur = 0;

  // Instrucción de lanzamiento
  if (!ball.launched) {
    ctx.fillStyle = "rgba(255,0,255,0.7)";
    ctx.font = "14px monospace";
    ctx.textAlign = "center";
    ctx.fillText("ESPACIO para lanzar", W / 2, H / 2);
  }
}
```

**e) Controles:**

```js
const keys = {};
function onKeyDown(e) {
  keys[e.code] = true;
  if (e.code === "KeyZ" || e.code === "ArrowLeft")
    leftFlipper.targetAngle = leftFlipper.activeAngle;
  if (e.code === "KeyX" || e.code === "ArrowRight")
    rightFlipper.targetAngle = rightFlipper.activeAngle;
  if (e.code === "Space" && !ball.launched) {
    ball.launched = true;
    ball.vx = -1.5;
    ball.vy = -10;
  }
}
function onKeyUp(e) {
  keys[e.code] = false;
  if (e.code === "KeyZ" || e.code === "ArrowLeft") leftFlipper.targetAngle = leftFlipper.restAngle;
  if (e.code === "KeyX" || e.code === "ArrowRight")
    rightFlipper.targetAngle = rightFlipper.restAngle;
}
document.addEventListener("keydown", onKeyDown);
document.addEventListener("keyup", onKeyUp);
```

**f) Loop principal:**

```js
function lerp(a, b, t) {
  return a + (b - a) * t;
}

function loop() {
  if (!_paused) {
    leftFlipper.angle = lerp(leftFlipper.angle, leftFlipper.targetAngle, 0.3);
    rightFlipper.angle = lerp(rightFlipper.angle, rightFlipper.targetAngle, 0.3);
    updateBall();
  }
  draw();
  animId = requestAnimationFrame(loop);
}
```

**g) Dispatchers de HUD:**

```js
function dispatchScore() {
  window.dispatchEvent(new CustomEvent("av:scoreupdate", { detail: { score } }));
}
function dispatchLives() {
  window.dispatchEvent(new CustomEvent("av:livesupdate", { detail: { lives } }));
}
```

**h) API de ventana:**

```js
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

Siguiendo el patrón de `isAsteroides` / `isArkanoid` / `isSerpentina`:

- **5a** `const isFlipperNeon = id === "flipper-neon";`

- **5b** `useEffect` de carga de script:

```ts
useEffect(() => {
  if (!isFlipperNeon) return;
  if (document.querySelector('script[src*="flipper-neon"]')) return;
  const s = document.createElement("script");
  s.src = "/games/flipper-neon/game.js";
  document.body.appendChild(s);
  return () => {
    window.AV_FLIPPER_NEON?.destroy();
    document
      .querySelectorAll('script[src*="flipper-neon"]')
      .forEach((el) => document.body.removeChild(el));
  };
}, [isFlipperNeon]);
```

- **5c** `useEffect` de eventos (`av:gameover`, `av:scoreupdate`, `av:livesupdate`) — clonar patrón de los juegos existentes, guardiando con `if (!isFlipperNeon) return;`.

- **5d** Rama en `togglePause`:

```ts
if (isFlipperNeon) {
  next ? window.AV_FLIPPER_NEON?.pause() : window.AV_FLIPPER_NEON?.resume();
}
```

- **5e** Rama en `handleRestart`:

```ts
if (isFlipperNeon) window.AV_FLIPPER_NEON?.restart();
```

- **5f** Canvas en JSX — 400×700, portrait (ratio 4:7 ≈ 1:1.75). Centrar en CRT landscape con `width: 34.3%` (derivado: `400/700 × 100% × (600/800) = 42.86%`; más preciso: mantener `height: 100%` del CRT 600px y calcular `width = 100% × 400/700 ≈ 57.1%` del 600px height, pero el CRT mide 800px ancho → `width = 600 × (400/700) / 800 × 100% ≈ 42.9%`):

```tsx
{isAsteroides || isTetris || isArkanoid || isSerpentina || isFlipperNeon ? (
  <canvas
    id={
      isTetris ? "av-tetris-canvas"
      : isArkanoid ? "av-arkanoid-canvas"
      : isSerpentina ? "av-serpentina-canvas"
      : isFlipperNeon ? "av-flipper-neon-canvas"
      : "av-game-canvas"
    }
    width={isTetris ? 300 : isSerpentina ? 480 : isFlipperNeon ? 400 : 800}
    height={isTetris || isSerpentina ? 480 : isFlipperNeon ? 700 : 600}
    style={
      isTetris
        ? { position:"absolute", top:0, bottom:0, left:"50%", transform:"translateX(-50%)", height:"100%", width:"37.5%", display:"block" }
      : isSerpentina
        ? { position:"absolute", top:0, bottom:0, left:"50%", transform:"translateX(-50%)", height:"100%", width:"75%", display:"block" }
      : isFlipperNeon
        ? { position:"absolute", top:0, bottom:0, left:"50%", transform:"translateX(-50%)", height:"100%", width:"34.3%", display:"block" }
      : { position:"absolute", inset:0, width:"100%", height:"100%", display:"block" }
    }
  />
) : (
  /* placeholder existente */
)}
```

- **5g** Añadir `isFlipperNeon` a las dos condiciones que frenan el ticker de score y el cálculo de nivel.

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
2. Navegar a `/biblioteca` — verificar que la card de FLIPPER NEÓN aparece con cover magenta y bumpers CSS decorativos.
3. Navegar a `/juego/flipper-neon/jugar`.
4. Verificar que el canvas portrait aparece centrado en el CRT con la mesa de pinball (bumpers y flippers visibles).
5. Lanzar la bola con `Espacio`.
6. Mover los flippers con `Z` / `X` o flechas izquierda/derecha.
7. PAUSA congela el loop; REANUDAR lo restaura.
8. Perder las 3 vidas — el modal React aparece con la puntuación real del canvas.
9. "GUARDAR PUNTUACIÓN" escribe en `localStorage.av_scores` y en Supabase `scores`.
10. "JUGAR DE NUEVO" reinicia sin recargar la página.
11. El leaderboard lateral muestra las puntuaciones filtradas por `"flipper-neon"`.
12. Los juegos `asteroides`, `tetris`, `arkanoid`, `serpentina` y `frogger` no presentan regresiones.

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
- [ ] Las rampas laterales suman puntos al ser alcanzadas.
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
- **Sí: canvas portrait 400×700.** Pinball es un juego vertical por naturaleza; forzarlo a landscape deformaría la física y la experiencia visual. Se centra dentro del CRT 4:3 con `height: 100%` y `width: 34.3%`.
- **Sí: física implementada en JS puro (sin librería).** Gravedad constante + rebote elástico en bumpers + colisión bola–segmento para flippers es suficiente para la mecánica. No se necesita Box2D ni Matter.js.
- **Sí: flippers controlados por teclado (`Z`/`X` o flechas).** Controls estándar de pinball en teclado; evita conflictos con la barra espaciadora que controla el lanzamiento.
- **Sí: reutilizar tabla `scores` existente.** Campo `game = "flipper-neon"` para filtrar.
- **Sí: `av:livesupdate` reporta vidas restantes.** El slot "vidas" del HUD React muestra las bolas disponibles, que es la métrica de supervivencia en pinball.
- **No: modo multiball ni misiones.** Fuera de scope; añaden complejidad sin mejorar la integración base. Ver Variante 2.
- **No: sonido.** No hay assets de audio disponibles.

---

## Identified risks

| Riesgo                                                 | Mitigación                                                                                                                                                                           |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Colisión bola–flipper inestable (ball clipping)        | Añadir corrección de posición después de cada colisión para sacar la bola fuera del segmento. Ver `collideFlipper` en Paso 3.                                                        |
| Canvas portrait desbordando el CRT                     | El CRT tiene `overflow: hidden`; `width: 34.3%` + `height: 100%` garantiza que no desborde horizontalmente.                                                                          |
| `keydown` duplicado en HMR                             | Guard `document.querySelector('script[src*="flipper-neon"]')` en el `useEffect` de carga; `destroy()` limpia los listeners.                                                          |
| Físca de flipper demasiado simple (ball "atravesando") | Usar `lerp` para suavizar el ángulo del flipper y reducir el delta de posición entre frames; ajustar `FLIPPER_THICK` si necesario.                                                   |
| Puntuación infinita por rampas laterales               | La zona de rampas tiene un cooldown implícito: solo se activa cuando la bola cruza el umbral `x < 50` o `x > W - 50`; la velocidad horizontal postrebote aleja la bola de inmediato. |

---

## What is not in this spec

- Controles táctiles.
- Modo multiball (activable por bumpers especiales) — ver Variante 2.
- Misiones y targets en fila — ver Variante 2.
- Tabla de mejores puntuaciones por número de bolas.
- Sonido.
- Tabla de dificultad (velocidad inicial configurable).
- Planchas o guías animadas (kickback).

Cada uno, si llega, va en su propio spec.
