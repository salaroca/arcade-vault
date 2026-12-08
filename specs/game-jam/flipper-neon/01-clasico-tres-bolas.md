# SPEC — Integración del juego Flipper Neón en canvas con leaderboard (Variante 1: Clásico de 3 bolas)

> **Status:** Draft
> **Depends on:** SPEC 05, SPEC 06
> **Date:** 2026-12-08
> **Objective:** Crear desde cero un pinball clásico de mesa vertical (`flipper-neon`) en canvas portrait 300×600 con 3 bolas, bumpers, slingshots, blancos abatibles y multiplicador de bonus, integrarlo en la plataforma Next.js siguiendo el patrón de SPEC 05/07 y conectarlo al leaderboard de Supabase de SPEC 06.

---

## Scope

**In:**

- Añadir entrada `id: "flipper-neon"` en `app/data/games.ts` y registrar el id en el `Set` `IMPLEMENTED`.
- Crear `public/games/flipper-neon/game.js` desde cero (no existe juego de referencia en `references/started-games/`): física de bola con gravedad, dos flippers, lanzador (plunger), 3 pop bumpers, 2 slingshots, 3 blancos abatibles, 3 carriles rollover superiores y bonus de fin de bola con multiplicador.
- Partida de **3 bolas** (vidas) con **ball save** de 6 s al comienzo de cada bola y **bola extra** única al alcanzar 50.000 puntos.
- Modificar `app/juego/[id]/jugar/GamePlayer.tsx` para que, cuando `id === "flipper-neon"`, cargue el canvas real en modo portrait (mismo encaje que Tetris: `crt--portrait` + `width: 37.5%`).
- Corregir el helper `avControls(id)` de `GamePlayer.tsx` para que los ids con guion (`flipper-neon`) resuelvan a `window.AV_FLIPPER_NEON`.
- Conectar PAUSA, game-over y restart del canvas al shell de React vía `window.AV_FLIPPER_NEON` y eventos custom (`av:gameover`, `av:scoreupdate`, `av:livesupdate`, `av:levelupdate`).
- Configuración de `TouchControls` para el nuevo juego (flipper izquierdo, flipper derecho, lanzador).
- Cover art CSS `.cover-flipper-neon`.
- Leaderboard filtrado por `"flipper-neon"` en `/juego/flipper-neon` (columna derecha, igual que el resto de juegos).

**Out of scope:**

- TILT / nudge de la mesa.
- Multibola, rampas con raíles y modos de misión (ver Variante 2).
- Sonido y música.
- Editor de mesas o mesas múltiples.
- Física de rotación (spin) de la bola.
- Paginación del leaderboard.

---

## Data model

No se introducen nuevas estructuras de datos persistentes. Reutiliza la tabla `scores` y `lib/supabase/scores.ts` creados en SPEC 06. El campo `game` tomará el valor `"flipper-neon"`.

**Estado interno de `game.js`** (todo encapsulado en una IIFE para no contaminar `window` salvo `AV_FLIPPER_NEON`):

```js
// Dimensiones y canvas
const W = 300, H = 600;                       // canvas lógico portrait 1:2
const canvas = document.getElementById("av-flipper-neon-canvas");
const ctx = canvas?.getContext("2d");

// Física
const GRAVITY = 900;          // px/s²
const BALL_R = 7;             // radio de la bola
const MAX_SPEED = 1400;       // px/s, clamp de seguridad anti-túnel
const SUBSTEPS = 4;           // subpasos por frame (dt fijo = 1/240 s)
const WALL_RESTITUTION = 0.55;

// Flippers
const FLIPPER_LEN = 52;
const FLIPPER_W = 6;                           // radio del capsule
const FLIPPER_REST = 0.5, FLIPPER_UP = -0.45;  // rad (espejado en el derecho)
const FLIPPER_SPEED = 18;                      // rad/s
const flippers = [
  { side: "L", px: 88,  py: 540, angle: FLIPPER_REST, omega: 0, pressed: false },
  { side: "R", px: 212, py: 540, angle: FLIPPER_REST, omega: 0, pressed: false },
];

// Elementos de la mesa
const walls = [/* segmentos {x1,y1,x2,y2} del contorno, guías y carril de lanzamiento */];
const bumpers = [ { x: 110, y: 190, r: 16, flash: 0 }, { x: 190, y: 190, r: 16, flash: 0 }, { x: 150, y: 250, r: 16, flash: 0 } ];
const slings  = [/* 2 segmentos activos sobre los flippers, kick 380 px/s */];
const targets = [ { x: 40, y: 300, w: 6, h: 22, down: false }, /* ×3 */ ];
const lanes   = [ { x: 105, lit: false }, { x: 150, lit: false }, { x: 195, lit: false } ]; // carriles N-E-O

// Bola y lanzador
let ball = { x: 283, y: 560, vx: 0, vy: 0 };
let plungerCharge = 0;        // 0..1, se carga manteniendo ESPACIO / ↓ durante 1 s
let launching = true;         // bola en el carril de lanzamiento

// Partida
let score = 0;
let balls = 3;                // vidas → av:livesupdate
let multiplier = 1;           // 1..5 → av:levelupdate (slot "Nivel" del HUD)
let bonus = 0;                // acumulado de la bola actual
let ballSaveUntil = 0;        // timestamp (ms) del fin del ball save
let extraBallAwarded = false;
let state = "launch";         // 'launch' | 'play' | 'drain' | 'gameover'
let isPaused = false;
let animId = null;
let lastTs = 0;
let _gameOverFired = false;
```

**Tabla de puntuación:**

| Elemento                      | Puntos                         | Efecto extra                                     |
| ----------------------------- | ------------------------------ | ------------------------------------------------ |
| Slingshot                     | 10                             | `bonus += 10`                                    |
| Pop bumper                    | 100                            | Kick radial 520 px/s, `bonus += 50`              |
| Blanco abatible               | 250                            | `bonus += 100`                                   |
| Los 3 blancos abatidos        | 1.500                          | `multiplier = min(5, multiplier + 1)`, se rearman |
| Carril rollover               | 50                             | Enciende el carril                               |
| Los 3 carriles encendidos     | 1.000                          | Reinicia carriles, `ball save` +6 s              |
| Fin de bola                   | `bonus × multiplier`           | `bonus = 0`, `multiplier = 1`                    |
| Umbral 50.000 (una vez)       | —                              | `balls += 1`                                     |

---

## Implementation plan

### Paso 1 — Entrada en `games.ts`

Añadir al array `GAMES` (al final, tras `frogger`):

```ts
{
  id: "flipper-neon",
  title: "FLIPPER NEÓN",
  short: "Mantén viva la bola a golpe de flipper entre bumpers de neón.",
  long: "Una mesa de pinball cableada directamente a la red: bumpers que escupen plasma, blancos que caen en cascada y dos flippers como única defensa. Tres bolas, un multiplicador que crece con cada combo y la gravedad siempre en tu contra. Que no se te escape por el desagüe.",
  cat: "ARCADE",
  cover: "cover-flipper-neon",
  color: "magenta",
  best: 0,
  plays: "0",
}
```

Y añadir el id al set de implementados:

```ts
export const IMPLEMENTED = new Set(["asteroides", "tetris", "arkanoid", "serpentina", "frogger", "flipper-neon"]);
```

Verificar: `grep '"flipper-neon"' app/data/games.ts` devuelve **dos** coincidencias (entrada + `IMPLEMENTED`).

### Paso 2 — Assets públicos y cover art CSS

**2a — Crear la carpeta del juego** (no hay assets binarios: todo se dibuja con primitivas de canvas):

```bash
mkdir -p public/games/flipper-neon
touch public/games/flipper-neon/game.js
```

Verificar: `public/games/flipper-neon/game.js` existe.

**2b — Cover art CSS:**

Añadir la clase `.cover-flipper-neon` en `app/globals.css`, justo antes del comentario `/* ===== detail screen ===== */`:

```css
.cover-flipper-neon {
  background: radial-gradient(ellipse at 50% 20%, #2a0033 0%, #0a0010 70%);
  position: relative;
  overflow: hidden;
}
/* bumpers + bola */
.cover-flipper-neon::after {
  content: "";
  position: absolute;
  inset: 0;
  background:
    radial-gradient(circle at 35% 32%, var(--magenta) 0 7%, transparent 7.5%),
    radial-gradient(circle at 65% 32%, var(--cyan) 0 7%, transparent 7.5%),
    radial-gradient(circle at 50% 50%, var(--yellow) 0 7%, transparent 7.5%),
    radial-gradient(circle at 58% 68%, var(--ink) 0 2.5%, transparent 3%);
  filter: drop-shadow(0 0 8px rgba(255, 0, 110, 0.5));
}
/* flippers */
.cover-flipper-neon::before {
  content: "";
  position: absolute;
  left: 20%;
  right: 20%;
  bottom: 10%;
  height: 16%;
  background:
    linear-gradient(160deg, transparent 42%, var(--magenta) 42% 58%, transparent 58%) left / 46% 100% no-repeat,
    linear-gradient(20deg, transparent 42%, var(--magenta) 42% 58%, transparent 58%) right / 46% 100% no-repeat;
  filter: drop-shadow(0 0 6px var(--magenta));
}
```

Verificar: la card del juego en `/biblioteca` muestra el cover magenta con tres bumpers y dos flippers.

### Paso 3 — Crear `public/games/flipper-neon/game.js`

Archivo nuevo, vanilla JS, envuelto en una IIFE. Estructura obligatoria (la lógica de cada función se implementa según el Data model):

```js
(() => {
  // ── a) Canvas id + null-check defensivo ──
  const canvas = document.getElementById("av-flipper-neon-canvas");
  if (!canvas) return; // montado fuera de GamePlayer: no hacer nada
  const ctx = canvas.getContext("2d");

  // ── constantes y estado (ver Data model) ──
  // ...

  // ── b) Input (teclado; TouchControls despacha KeyboardEvent sobre document) ──
  const LEFT_KEYS = ["ArrowLeft", "KeyZ"];
  const RIGHT_KEYS = ["ArrowRight", "KeyM", "Slash"];
  const PLUNGER_KEYS = ["Space", "ArrowDown"];
  function onKeyDown(e) {
    if (LEFT_KEYS.includes(e.code)) flippers[0].pressed = true;
    if (RIGHT_KEYS.includes(e.code)) flippers[1].pressed = true;
    if (PLUNGER_KEYS.includes(e.code)) { holdingPlunger = true; e.preventDefault(); }
    if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
  }
  function onKeyUp(e) {
    if (LEFT_KEYS.includes(e.code)) flippers[0].pressed = false;
    if (RIGHT_KEYS.includes(e.code)) flippers[1].pressed = false;
    if (PLUNGER_KEYS.includes(e.code)) { holdingPlunger = false; releasePlunger(); }
  }
  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("keyup", onKeyUp);

  // ── c) Física ──
  // step(dt): flippers → integrar bola (gravedad, clamp MAX_SPEED) → colisiones
  //   collideSegment(seg, restitution): círculo-vs-segmento por punto más cercano.
  //   collideFlipper(f): capsule; velocidad de superficie = omega × r en el punto de contacto,
  //     se suma a la normal de rebote (restitución 0.3) → así el golpe "dispara" la bola.
  //   collideBumper(b): rebote radial a 520 px/s + puntos.
  //   lanes / targets: tests AABB, actualizan score/bonus/multiplier.
  // Desagüe: ball.y > H + BALL_R → drainBall().

  // ── d) Puntuación y eventos de HUD ──
  function addScore(pts) {
    score += pts;
    if (!extraBallAwarded && score >= 50000) {
      extraBallAwarded = true;
      balls += 1;
      emitLives();
    }
    window.dispatchEvent(new CustomEvent("av:scoreupdate", { detail: { score } }));
  }
  function emitLives() {
    window.dispatchEvent(new CustomEvent("av:livesupdate", { detail: { lives: balls } }));
  }
  function emitLevel() {
    window.dispatchEvent(new CustomEvent("av:levelupdate", { detail: { level: multiplier } }));
  }

  // ── e) Desagüe, fin de bola y game-over ──
  function drainBall() {
    if (performance.now() < ballSaveUntil) { resetBallToPlunger(); return; } // ball save
    addScore(bonus * multiplier);
    bonus = 0; multiplier = 1; emitLevel();
    balls -= 1; emitLives();
    if (balls <= 0) { endGame(); return; }
    resetBallToPlunger();
    ballSaveUntil = performance.now() + 6000;
  }
  function endGame() {
    state = "gameover";
    if (!_gameOverFired) {
      _gameOverFired = true;
      window.dispatchEvent(new CustomEvent("av:gameover", { detail: { score } }));
    }
  }

  // ── f) Loop con dt fijo ──
  function loop(ts) {
    const frame = Math.min(0.033, (ts - lastTs) / 1000 || 0);
    lastTs = ts;
    if (!isPaused && state !== "gameover") {
      const dt = frame / SUBSTEPS;
      for (let i = 0; i < SUBSTEPS; i++) step(dt);
    }
    draw(); // mesa, elementos con glow (shadowBlur), bola, flippers, barra de carga del plunger,
            // texto "BALL SAVE" parpadeante y overlay "GAME OVER" en el propio canvas
    animId = requestAnimationFrame(loop);
  }

  // ── g) init / API de ventana ──
  function init() {
    score = 0; balls = 3; multiplier = 1; bonus = 0;
    extraBallAwarded = false; _gameOverFired = false; isPaused = false;
    resetTable();            // rearmar blancos, apagar carriles
    resetBallToPlunger();
    ballSaveUntil = performance.now() + 6000;
    state = "launch";
    window.dispatchEvent(new CustomEvent("av:scoreupdate", { detail: { score } }));
    emitLives(); emitLevel();
    if (animId) cancelAnimationFrame(animId);
    lastTs = performance.now();
    animId = requestAnimationFrame(loop);
  }

  window.AV_FLIPPER_NEON = {
    pause()   { isPaused = true; },
    resume()  { isPaused = false; lastTs = performance.now(); },
    restart() { init(); },
    destroy() {
      if (animId) cancelAnimationFrame(animId);
      animId = null;
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("keyup", onKeyUp);
      delete window.AV_FLIPPER_NEON;
    },
  };

  init();
})();
```

Reglas de implementación del archivo:

- **Anti-túnel:** dt fijo de 1/240 s (4 subpasos por frame a 60 fps) + clamp de velocidad a `MAX_SPEED`. Con `BALL_R = 7` y 1400 px/s el desplazamiento máximo por subpaso es ~5,8 px < radio.
- **Pausa al perder foco:** opcional; si se añade, usar `document.visibilitychange` y eliminar el listener en `destroy()`.
- **Sin dependencias externas** ni `import`: el archivo se carga como `<script>` clásico.

Verificar: `node --check public/games/flipper-neon/game.js` sin errores de sintaxis.

### Paso 4 — Declaración de tipo global en `GamePlayer.tsx`

Añadir al bloque `declare global` existente (que ya usa el tipo `AVGameControls`):

```ts
declare global {
  interface Window {
    AV_ASTEROIDES?: AVGameControls;
    AV_TETRIS?: AVGameControls;
    AV_ARKANOID?: AVGameControls;
    AV_SERPENTINA?: AVGameControls;
    AV_FLIPPER_NEON?: AVGameControls;
  }
}
```

### Paso 5 — Rama condicional en `GamePlayer.tsx`

`GamePlayer.tsx` ya es genérico para eventos, pausa y restart (SPEC 13). Los subpasos se adaptan a esa estructura:

- **5a — Variable de detección** (junto a `const isSerpentina`):

  ```ts
  const isFlipperNeon = id === "flipper-neon";
  ```

- **5b — `useEffect` de carga del script** (clonar el patrón de Tetris, un único script):

  ```ts
  useEffect(() => {
    if (!isFlipperNeon) return;
    if (document.querySelector('script[src*="flipper-neon"]')) return;
    const script = document.createElement("script");
    script.src = "/games/flipper-neon/game.js";
    document.body.appendChild(script);
    return () => {
      window.AV_FLIPPER_NEON?.destroy();
      document.body.removeChild(script);
    };
  }, [isFlipperNeon]);
  ```

- **5c — `useEffect` de eventos:** no requiere código nuevo. El listener genérico (`av:gameover`, `av:scoreupdate`, `av:livesupdate`, `av:levelupdate`) se activa porque `implemented === true` tras el Paso 1. Verificar que `flipper-neon` está en `IMPLEMENTED`.

- **5d — `togglePause` / 5e — `handleRestart`:** ambos usan `avControls(id)`, que construye `AV_${id.toUpperCase()}` → `AV_FLIPPER-NEON` (con guion) y **no encontraría** la API. Corregir el helper una sola vez:

  ```ts
  function avControls(id: string): AVGameControls | undefined {
    return (window as unknown as Record<string, AVGameControls | undefined>)[
      `AV_${id.toUpperCase().replace(/-/g, "_")}`
    ];
  }
  ```

  Es retrocompatible: los ids actuales no contienen guiones o no usan `avControls` con guion.

- **5f — Canvas en JSX:** Flipper Neón es portrait 300×600, idéntico encaje que Tetris. Ampliar las tres expresiones:

  ```tsx
  <div className={`crt${isTetris || isFlipperNeon ? " crt--portrait" : isSerpentina ? " crt--square" : ""}`}>
  ...
  id={
    isTetris ? "av-tetris-canvas"
    : isArkanoid ? "av-arkanoid-canvas"
    : isSerpentina ? "av-serpentina-canvas"
    : isFlipperNeon ? "av-flipper-neon-canvas"
    : "av-game-canvas"
  }
  width={isTetris || isFlipperNeon ? 300 : isSerpentina ? 480 : 800}
  height={isTetris || isFlipperNeon ? 600 : isSerpentina ? 480 : 600}
  style={
    isTetris || isFlipperNeon
      ? { position: "absolute", top: 0, bottom: 0, left: "50%", transform: "translateX(-50%)",
          height: "100%", width: "37.5%", display: "block" }
      : /* ramas existentes sin cambios */
  }
  ```

- **5g — Ticker de score demo:** no requiere cambios; el ticker está condicionado por `implemented`, que ya es `true` para `flipper-neon`. Verificar que el score no sube solo durante la partida.

- **5h — `TouchControls`:** añadir en `GAME_CONFIGS` de `app/components/TouchControls.tsx`:

  ```ts
  "flipper-neon": {
    up: null,
    down: null,
    left: k("ArrowLeft", "ArrowLeft", "◣"),
    right: k("ArrowRight", "ArrowRight", "◢"),
    a: k(" ", "Space", "⇧"),
    b: null,
  },
  ```

Verificar: `tsc --noEmit` sin errores.

### Paso 6 — Tabla `scores` en Supabase

La tabla `scores` ya existe (SPEC 06). Insertar el registro en `games`:

```sql
INSERT INTO games (id, title)
VALUES ('flipper-neon', 'FLIPPER NEÓN')
ON CONFLICT (id) DO NOTHING;
```

Verificar: `SELECT * FROM games WHERE id = 'flipper-neon';` devuelve la fila.

### Paso 7 — Smoke test

1. Arrancar `next dev`.
2. Navegar a `/biblioteca` — la card de Flipper Neón aparece con el cover CSS magenta.
3. Navegar a `/juego/flipper-neon/jugar`.
4. El canvas portrait aparece centrado en el CRT con la mesa, los bumpers y la bola en el carril de lanzamiento.
5. Mantener ESPACIO carga el lanzador (barra visible); al soltar, la bola sube por el carril y entra en la mesa.
6. ← / Z y → / M accionan los flippers y golpean la bola con fuerza proporcional al movimiento.
7. Golpear un bumper suma 100 puntos y el HUD React se actualiza en tiempo real; abatir los 3 blancos sube el multiplicador (slot "Nivel").
8. Perder la bola en los primeros 6 s → "BALL SAVE", la bola vuelve al lanzador sin restar vida.
9. PAUSA congela la bola y los flippers; REANUDAR continúa sin salto de posición.
10. Perder las 3 bolas — el modal React aparece con la puntuación del evento `av:gameover` (incluido el último bonus).
11. "GUARDAR PUNTUACIÓN" escribe en `localStorage.av_scores` y en Supabase `scores`.
12. "JUGAR DE NUEVO" reinicia sin recargar la página (3 bolas, score 0, multiplicador 1).
13. El leaderboard lateral muestra las puntuaciones filtradas por `"flipper-neon"`.
14. En móvil/tablet, los botones táctiles accionan flippers y lanzador.
15. `asteroides`, `tetris`, `arkanoid`, `serpentina` y `frogger` no presentan regresiones (pausa y restart siguen funcionando tras el cambio de `avControls`).

---

## Acceptance criteria

- [ ] `GAMES.find(g => g.id === "flipper-neon")` existe en `games.ts` y `IMPLEMENTED.has("flipper-neon")` es `true`.
- [ ] `public/games/flipper-neon/game.js` es accesible en `GET /games/flipper-neon/game.js`.
- [ ] `window.AV_FLIPPER_NEON.pause/resume/restart/destroy` están definidos cuando el juego está cargado.
- [ ] `avControls("flipper-neon")` devuelve `window.AV_FLIPPER_NEON`.
- [ ] El canvas `av-flipper-neon-canvas` (300×600) aparece centrado en el frame CRT portrait.
- [ ] La bola no atraviesa paredes ni flippers a velocidad máxima (anti-túnel).
- [ ] PAUSA congela el loop; REANUDAR lo restaura.
- [ ] El ball save devuelve la bola sin restar vida durante los 6 s iniciales de cada bola.
- [ ] Al perder la última bola, el modal React aparece con la puntuación del evento `av:gameover`.
- [ ] `av:gameover` se emite una sola vez por partida (`_gameOverFired`).
- [ ] "GUARDAR PUNTUACIÓN" persiste en `localStorage.av_scores` y en Supabase `scores`.
- [ ] "JUGAR DE NUEVO" llama a `restart()` sin recargar la página.
- [ ] `destroy()` elimina los listeners de teclado (salir y volver a entrar no duplica el input).
- [ ] El leaderboard lateral muestra puntuaciones filtradas por `"flipper-neon"`.
- [ ] El resto de juegos implementados no presentan regresiones.
- [ ] `tsc --noEmit` no produce errores.
- [ ] `node --check public/games/flipper-neon/game.js` sin errores de sintaxis.

---

## Decisions

- **Sí: `public/` + `<script>` dinámico en lugar de import ESM.** Mantiene el patrón de SPEC 05/07/08/09: el juego es un script vanilla aislado que se comunica con React solo por `window.AV_*` y eventos custom. Un módulo ESM obligaría a pasar por el bundler y romper la simetría con el resto del catálogo.
- **Sí: crear `game.js` desde cero.** No hay pinball en `references/started-games/`. Se encapsula en una IIFE para no filtrar globals más allá de `window.AV_FLIPPER_NEON`.
- **Sí: reutilizar la tabla `scores` existente.** Creada en SPEC 06 con el campo `game` para filtrar. No se crea tabla nueva.
- **Sí: leaderboard en la página del juego.** Patrón establecido en SPEC 06; `<Leaderboard game="flipper-neon" />` ya lo pinta `app/juego/[id]/page.tsx` de forma genérica.
- **Sí: canvas portrait (300×600).** Una mesa de pinball es vertical por naturaleza; se reutiliza exactamente el encaje de Tetris (`crt--portrait` + `width: 37.5%`) en lugar de inventar un modificador nuevo.
- **Sí: corregir `avControls` para ids con guion.** `flipper-neon` es el primer juego implementado con guion en el id que depende del helper genérico; `AV_FLIPPER-NEON` no es un identificador válido. Reemplazar `-` por `_` es un cambio de una línea y retrocompatible.
- **Sí: multiplicador en el slot "Nivel".** El HUD ya escucha `av:levelupdate`; mostrar el multiplicador ahí evita tocar el layout del HUD.
- **Sí: física con dt fijo y subpasos.** Determinista e independiente del framerate; evita que la bola atraviese flippers en pantallas de 30 fps.
- **No: TILT.** Añade complejidad de input (detección de agitado) sin valor claro en teclado; queda para un spec futuro.

---

## Identified risks

| Riesgo                                                               | Mitigación                                                                                                                            |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Efecto túnel: la bola atraviesa flippers o paredes a alta velocidad  | dt fijo 1/240 s, clamp a `MAX_SPEED`, colisión por punto más cercano y corrección de penetración (empujar la bola fuera por la normal). |
| Bola atrapada en reposo (sobre un flipper levantado o en una esquina) | Si `|v| < 5 px/s` durante 3 s fuera del lanzador, aplicar un pequeño impulso aleatorio ("kickout").                                    |
| `avControls` no encuentra `AV_FLIPPER-NEON`                          | Corrección del helper en el Paso 5d; criterio de aceptación específico.                                                               |
| Listeners de teclado duplicados al navegar y volver                  | `destroy()` elimina `keydown`/`keyup`; guard `script[src*="flipper-neon"]` en el `useEffect` de carga.                                |
| Flippers poco responsivos en táctil (latencia de botones)            | Los botones de `TouchControls` emiten `keydown` en `pointerdown` y `keyup` en `pointerup`; verificar en el smoke test 14.              |
| Coste de `shadowBlur` en móviles de gama baja                        | Limitar el glow a bola, bumpers y flippers; dibujar la mesa estática en un canvas offscreen una sola vez en `init()`.                  |
| Ráfagas de `av:scoreupdate` en combos de bumpers                     | El HUD actualiza por ref sin re-render (SPEC 13); no requiere throttling.                                                             |

---

## What is **not** in this spec

- TILT / nudge de la mesa.
- Multibola, rampas y modos de misión (cubiertos por la Variante 2).
- Efectos de sonido y música.
- Varias mesas seleccionables.
- Spin de la bola y física de fricción rotacional.
- Leaderboard por mesa o por modo.

Cada uno, si llega, va en su propio spec.
