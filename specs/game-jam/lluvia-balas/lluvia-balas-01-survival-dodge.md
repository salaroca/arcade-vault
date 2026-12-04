# SPEC — Integración del juego Lluvia de Balas en canvas con leaderboard (Variante 1 — Survival Dodge)

> **Status:** Draft
> **Depends on:** SPEC 05, SPEC 06
> **Date:** 2026-12-04
> **Objective:** Integrar un bullet hell de pura supervivencia (`lluvia-balas`) en canvas portrait 450×600, donde el jugador esquiva patrones densos de proyectiles con hitbox mínima y modo focus, puntuando por tiempo sobrevivido y grazing, conectado al leaderboard de Supabase de SPEC 06.

---

## Scope

**In:**

- Añadir entrada `id: "lluvia-balas"` en `app/data/games.ts` y añadirla al `Set` `IMPLEMENTED`.
- Crear `public/games/lluvia-balas/game.js` desde cero con la lógica bullet hell de supervivencia (sin disparo del jugador).
- Hitbox mínima (3–4px) independiente del sprite; modo focus al mantener `Shift` (velocidad reducida + hitbox visible).
- Sistema de grazing: rozar una bala sin ser golpeado suma puntos.
- Patrones de balas procedurales que escalan en densidad con el tiempo sobrevivido.
- Modificar `app/juego/[id]/jugar/GamePlayer.tsx` para que, cuando `id === "lluvia-balas"`, cargue el canvas real.
- Conectar PAUSA, game-over y restart al shell React vía `window.AV_LLUVIA_BALAS` y eventos custom.
- Leaderboard filtrado por `"lluvia-balas"` en `/juego/lluvia-balas`.

**Out of scope:**

- Disparo del jugador / destrucción de enemigos (eso es la Variante 2 — Boss Rush).
- Controles táctiles / mobile.
- Jefes con fases y barra de vida.
- Power-ups o bombas.
- Múltiples vidas (esta variante es muerte instantánea, 1 vida).
- Sonido.

---

## Data model

Reutiliza la tabla `scores` y `lib/supabase/scores.ts` creados en SPEC 06. El campo `game` tomará el valor `"lluvia-balas"`.

Estado interno de `game.js`:

```js
// Dimensiones fijas
const CANVAS_W = 450; // id: "av-lluvia-balas-canvas"
const CANVAS_H = 600; // portrait, ratio 3:4
const HITBOX_R = 3.5; // radio de la hitbox real del jugador (px)
const PLAYER_R = 11; // radio visual del sprite del jugador
const SPEED_NORMAL = 4.2; // px/frame
const SPEED_FOCUS = 1.7; // px/frame en modo focus
const GRAZE_R = 14; // radio para contar "graze" (rozar sin morir)

const state = {
  player: { x: CANVAS_W / 2, y: CANVAS_H - 70 },
  bullets: [], // { x, y, vx, vy, r, color, grazed }
  emitters: [], // patrones activos que generan balas
  focus: false, // true mientras se mantiene Shift
  keys: {}, // teclas presionadas
  elapsed: 0, // ms sobrevividos
  graze: 0, // nº de roces acumulados
  score: 0, // floor(elapsed/100) + graze*25
  difficulty: 1, // escala cada 15s
  paused: false,
  animId: null,
  lastTs: 0,
  _gameOverFired: false,
};
```

La puntuación se calcula como `floor(elapsed_ms / 100) + graze * 25`: sobrevivir suma de forma continua y el grazing (jugar agresivo rozando balas) multiplica la recompensa.

---

## Implementation plan

### Paso 1 — Entrada en `games.ts`

Añadir al array `GAMES`:

```ts
{
  id: "lluvia-balas",
  title: "LLUVIA DE BALAS",
  short: "Esquiva patrones imposibles con hitbox mínima.",
  long: "El cielo se vuelve una malla de proyectiles de neón. Tu nave tiene un núcleo diminuto: solo ese punto es vulnerable. Mantén el foco para moverte con precisión milimétrica y roza las balas sin morir para multiplicar tu puntuación. Sobrevive mientras la tormenta se densifica sin piedad.",
  cat: "SHOOTER",
  cover: "cover-lluvia-balas",
  color: "magenta",
  best: 0,
  plays: "0",
}
```

Y añadir el id al `Set` `IMPLEMENTED`:

```ts
export const IMPLEMENTED = new Set([
  "asteroides",
  "tetris",
  "arkanoid",
  "serpentina",
  "lluvia-balas",
]);
```

Verificar: `grep '"lluvia-balas"' app/data/games.ts` devuelve ambas líneas (entrada en GAMES e IMPLEMENTED).

### Paso 2 — Assets públicos y cover art CSS

**2a — Crear la carpeta del juego:**

```bash
mkdir -p public/games/lluvia-balas
```

No hay sprites externos: todo se dibuja con primitivas de canvas (`arc`, gradientes radiales). El `game.js` se crea en el Paso 3.

Verificar: `public/games/lluvia-balas/` existe.

**2b — Cover art CSS:**

Añadir la clase `.cover-lluvia-balas` en `app/globals.css`, justo antes del comentario `/* ===== detail screen ===== */`. Diseño: fondo oscuro con una lluvia radial de puntos magenta (patrón de balas) y un núcleo cyan (el jugador) abajo:

```css
.cover-lluvia-balas {
  background: radial-gradient(ellipse at 50% 20%, #1a0018 0%, #06000a 100%);
  position: relative;
  overflow: hidden;
}
.cover-lluvia-balas::before {
  content: "";
  position: absolute;
  inset: 0;
  background:
    radial-gradient(circle at 20% 15%, var(--magenta) 0 2px, transparent 3px),
    radial-gradient(circle at 50% 10%, var(--magenta) 0 2px, transparent 3px),
    radial-gradient(circle at 78% 18%, var(--magenta) 0 2px, transparent 3px),
    radial-gradient(circle at 35% 35%, var(--magenta) 0 2px, transparent 3px),
    radial-gradient(circle at 65% 40%, var(--magenta) 0 2px, transparent 3px),
    radial-gradient(circle at 15% 50%, var(--magenta) 0 2px, transparent 3px),
    radial-gradient(circle at 85% 55%, var(--magenta) 0 2px, transparent 3px),
    radial-gradient(circle at 45% 60%, var(--magenta) 0 2px, transparent 3px);
  filter: drop-shadow(0 0 6px rgba(255, 0, 255, 0.6));
  opacity: 0.85;
}
.cover-lluvia-balas::after {
  content: "";
  position: absolute;
  left: 50%;
  bottom: 14%;
  transform: translateX(-50%);
  width: 10%;
  height: 10%;
  background: var(--cyan);
  border-radius: 50%;
  box-shadow:
    0 0 16px var(--cyan),
    0 0 28px rgba(0, 245, 255, 0.5);
}
```

Verificar: la card del juego en `/biblioteca` muestra el cover con lluvia magenta y núcleo cyan.

### Paso 3 — Crear `public/games/lluvia-balas/game.js`

Crear desde cero. El archivo debe:

**a) Canvas id:**

```js
const canvas = document.getElementById("av-lluvia-balas-canvas");
const ctx = canvas.getContext("2d");
```

**b) Estado y constantes** — Según el Data model anterior.

**c) Control del jugador** — Movimiento con flechas / WASD; modo focus al mantener `Shift`:

```js
document.addEventListener("keydown", (e) => {
  state.keys[e.key] = true;
  if (e.key === "Shift") state.focus = true;
});
document.addEventListener("keyup", (e) => {
  state.keys[e.key] = false;
  if (e.key === "Shift") state.focus = false;
});

function movePlayer() {
  const sp = state.focus ? SPEED_FOCUS : SPEED_NORMAL;
  const k = state.keys;
  if (k.ArrowLeft || k.a) state.player.x -= sp;
  if (k.ArrowRight || k.d) state.player.x += sp;
  if (k.ArrowUp || k.w) state.player.y -= sp;
  if (k.ArrowDown || k.s) state.player.y += sp;
  // clamp al canvas
  state.player.x = Math.max(PLAYER_R, Math.min(CANVAS_W - PLAYER_R, state.player.x));
  state.player.y = Math.max(PLAYER_R, Math.min(CANVAS_H - PLAYER_R, state.player.y));
}
```

**d) Emisores de patrones** — Función que genera patrones de balas desde el borde superior. Como mínimo implementar tres patrones y rotarlos/combinarlos según `state.difficulty`:

- **Abanico (fan):** ráfaga de N balas en arco desde un punto, apuntando hacia abajo.
- **Espiral:** emisor central que gira un ángulo fijo por frame, disparando una bala por tick.
- **Lluvia aleatoria:** balas verticales desde posiciones X aleatorias del borde superior.

La cadencia y el número de balas por patrón escalan con `state.difficulty`, que aumenta `+1` cada 15 s (`state.elapsed`).

**e) Colisiones, grazing y game-over** — En cada frame, para cada bala:

```js
const dx = b.x - state.player.x;
const dy = b.y - state.player.y;
const dist = Math.hypot(dx, dy);

// Game-over: la bala toca la hitbox mínima
if (dist < b.r + HITBOX_R) {
  if (!state._gameOverFired) {
    state._gameOverFired = true;
    window.dispatchEvent(new CustomEvent("av:gameover", { detail: { score: state.score } }));
  }
  state.paused = true; // congelar tras morir
  return;
}

// Graze: rozar sin morir, una sola vez por bala
if (!b.grazed && dist < b.r + GRAZE_R) {
  b.grazed = true;
  state.graze += 1;
}
```

**f) Cálculo de score + eventos HUD en tiempo real** — En el `update(dt)`:

```js
state.elapsed += dt;
state.score = Math.floor(state.elapsed / 100) + state.graze * 25;
window.dispatchEvent(new CustomEvent("av:scoreupdate", { detail: { score: state.score } }));
// Reutilizar el slot "vidas" del HUD para mostrar el contador de grazes:
window.dispatchEvent(new CustomEvent("av:livesupdate", { detail: { lives: state.graze } }));
```

**g) Render** — Fondo oscuro; balas como círculos con glow (gradiente radial magenta/cyan); jugador como sprite con `PLAYER_R`. En modo focus, dibujar un pequeño círculo blanco de radio `HITBOX_R` en el centro del jugador para revelar la hitbox real.

**h) Loop con delta-time y API de ventana:**

```js
function loop(ts) {
  if (!state.lastTs) state.lastTs = ts;
  const dt = ts - state.lastTs;
  state.lastTs = ts;
  if (!state.paused) {
    movePlayer();
    update(dt);
    render();
  }
  state.animId = requestAnimationFrame(loop);
}

function initGame() {
  state.player = { x: CANVAS_W / 2, y: CANVAS_H - 70 };
  state.bullets = [];
  state.emitters = [];
  state.focus = false;
  state.elapsed = 0;
  state.graze = 0;
  state.score = 0;
  state.difficulty = 1;
  state.paused = false;
  state.lastTs = 0;
  state._gameOverFired = false;
}

window.AV_LLUVIA_BALAS = {
  pause() {
    state.paused = true;
  },
  resume() {
    state.paused = false;
    state.lastTs = 0;
  },
  restart() {
    initGame();
  },
  destroy() {
    if (state.animId) cancelAnimationFrame(state.animId);
  },
};

initGame();
state.animId = requestAnimationFrame(loop);
```

> Nota: en `resume()` resetear `lastTs = 0` evita un salto grande de `dt` acumulado durante la pausa.

Verificar: `node --check public/games/lluvia-balas/game.js` sin errores de sintaxis.

### Paso 4 — Declaración de tipo global en `GamePlayer.tsx`

Añadir al bloque `declare global`:

```ts
AV_LLUVIA_BALAS?: {
  pause(): void;
  resume(): void;
  restart(): void;
  destroy(): void;
};
```

### Paso 5 — Rama condicional en `GamePlayer.tsx`

Siguiendo exactamente el patrón de `isAsteroides` / `isSerpentina`:

- **5a** `const isLluviaBalas = id === "lluvia-balas";`

- **5b** `useEffect` de carga del script:

```ts
useEffect(() => {
  if (!isLluviaBalas) return;
  if (document.querySelector('script[src*="lluvia-balas"]')) return;
  const script = document.createElement("script");
  script.src = "/games/lluvia-balas/game.js";
  document.body.appendChild(script);
  return () => {
    window.AV_LLUVIA_BALAS?.destroy();
    document.body.removeChild(script);
  };
}, [isLluviaBalas]);
```

- **5c** `useEffect` de eventos (`av:gameover`, `av:scoreupdate`, `av:livesupdate`) — clonar el de asteroides.

- **5d** Rama en `togglePause`: `if (isLluviaBalas) { next ? window.AV_LLUVIA_BALAS?.pause() : window.AV_LLUVIA_BALAS?.resume(); }`

- **5e** Rama en `handleRestart`: `if (isLluviaBalas) window.AV_LLUVIA_BALAS?.restart();`

- **5f** Canvas en JSX — 450×600 (portrait, ratio 3:4). Se centra horizontalmente dentro del CRT landscape. Con un CRT 4:3, para mantener el ratio 3:4 del canvas: `height: 100%` y `width: 56.25%` (derivado: `(3/4) / (4/3) = 9/16 = 56.25%`):

```tsx
{isAsteroides || isTetris || isArkanoid || isSerpentina || isLluviaBalas ? (
  <canvas
    id={
      isTetris ? "av-tetris-canvas"
      : isArkanoid ? "av-arkanoid-canvas"
      : isSerpentina ? "av-serpentina-canvas"
      : isLluviaBalas ? "av-lluvia-balas-canvas"
      : "av-game-canvas"
    }
    width={isTetris ? 300 : isSerpentina ? 480 : isLluviaBalas ? 450 : 800}
    height={isTetris ? 600 : isSerpentina ? 480 : isLluviaBalas ? 600 : 600}
    style={
      isTetris
        ? { position:"absolute", top:0, bottom:0, left:"50%", transform:"translateX(-50%)", height:"100%", width:"37.5%", display:"block" }
      : isSerpentina
        ? { position:"absolute", top:0, bottom:0, left:"50%", transform:"translateX(-50%)", height:"100%", width:"75%", display:"block" }
      : isLluviaBalas
        ? { position:"absolute", top:0, bottom:0, left:"50%", transform:"translateX(-50%)", height:"100%", width:"56.25%", display:"block" }
      : { position:"absolute", inset:0, width:"100%", height:"100%", display:"block" }
    }
  />
) : (
  /* placeholder existente */
)}
```

- **5g** Añadir `isLluviaBalas` a las dos condiciones que frenan el ticker de score y el cálculo de nivel:

```ts
if (over || paused || isAsteroides || isLluviaBalas /* ...otros */) return;
// ...
if (isAsteroides || isLluviaBalas /* ...otros */) return;
```

Verificar: `tsc --noEmit` sin errores.

### Paso 6 — Tabla `scores` en Supabase

La tabla `scores` ya existe (SPEC 06). Insertar el registro en `games`:

```sql
INSERT INTO games (id, title)
VALUES ('lluvia-balas', 'LLUVIA DE BALAS')
ON CONFLICT (id) DO NOTHING;
```

Verificar: `SELECT * FROM games WHERE id = 'lluvia-balas'` devuelve la fila.

### Paso 7 — Smoke test

1. Arrancar `next dev`.
2. Navegar a `/biblioteca` — verificar que la card de Lluvia de Balas muestra cover magenta con núcleo cyan.
3. Navegar a `/juego/lluvia-balas/jugar`.
4. Verificar que el canvas portrait aparece centrado en el CRT y empiezan a caer balas.
5. Mover el jugador con flechas/WASD; mantener `Shift` reduce la velocidad y muestra el punto de hitbox.
6. Rozar una bala sin morir incrementa el contador de graze (slot "vidas" del HUD).
7. PAUSA congela el loop; REANUDAR lo restaura sin salto de dificultad.
8. Al tocar la hitbox con una bala, el modal React aparece con la puntuación real (tiempo + graze).
9. "GUARDAR PUNTUACIÓN" escribe en `localStorage.av_scores` y en Supabase `scores`.
10. "JUGAR DE NUEVO" reinicia sin recargar la página.
11. El leaderboard lateral muestra las puntuaciones filtradas por `"lluvia-balas"`.
12. Los juegos `asteroides`, `tetris`, `arkanoid` y `serpentina` no presentan regresiones.

---

## Acceptance criteria

- [ ] `GAMES.find(g => g.id === "lluvia-balas")` existe en `games.ts` y `IMPLEMENTED` incluye `"lluvia-balas"`.
- [ ] `public/games/lluvia-balas/game.js` es accesible en `GET /games/lluvia-balas/game.js`.
- [ ] `window.AV_LLUVIA_BALAS.pause/resume/restart/destroy` están definidos cuando el juego está cargado.
- [ ] El canvas `av-lluvia-balas-canvas` (450×600) aparece centrado en el CRT (`width: 56.25%`).
- [ ] El jugador se mueve con flechas y WASD y queda confinado al canvas.
- [ ] Mantener `Shift` activa el modo focus: velocidad reducida y punto de hitbox visible.
- [ ] La hitbox real (`HITBOX_R`) es mucho menor que el sprite visible (`PLAYER_R`).
- [ ] Rozar una bala sin ser golpeado incrementa el contador de graze y la puntuación.
- [ ] La densidad de patrones de balas aumenta con el tiempo sobrevivido.
- [ ] PAUSA congela el loop; REANUDAR lo restaura sin salto de `dt`.
- [ ] Al tocar la hitbox, el modal React aparece con la puntuación del evento `av:gameover`.
- [ ] "GUARDAR PUNTUACIÓN" persiste en `localStorage.av_scores` y en Supabase `scores`.
- [ ] "JUGAR DE NUEVO" llama a `restart()` sin recargar la página.
- [ ] El leaderboard lateral muestra puntuaciones filtradas por `"lluvia-balas"`.
- [ ] El resto de juegos implementados no presentan regresiones.
- [ ] `tsc --noEmit` no produce errores.
- [ ] `node --check public/games/lluvia-balas/game.js` sin errores de sintaxis.

---

## Decisions

- **Sí: `public/` + `<script>` dinámico en lugar de import ESM.** Coherente con SPEC 05/07/08/09: el `game.js` usa globals (`window.AV_LLUVIA_BALAS`) y se carga vía `<script>` dinámico en un `useEffect`. Convertirlo a ESM no aporta valor y rompería el patrón establecido.
- **Sí: reutilizar la tabla `scores` existente.** Ya creada en SPEC 06 con campo `game` para filtrar. No se crea tabla nueva.
- **Sí: leaderboard en la página del juego.** Patrón de SPEC 06; `<Leaderboard game="lluvia-balas" />` como columna derecha.
- **Sí: canvas portrait 450×600 (ratio 3:4).** Un bullet hell clásico (danmaku) es vertical: las balas caen desde arriba y el campo de juego alto da espacio para esquivar. Portrait centrado en el CRT con `width: 56.25%`, análogo al patrón portrait de Tetris.
- **Sí: puntuación por tiempo + grazing.** Al no haber disparo del jugador, la métrica natural es la supervivencia; el grazing premia el juego agresivo y diferencia a los jugadores expertos, clave para un leaderboard interesante.
- **Sí: `av:livesupdate` reporta el contador de graze.** Esta variante tiene 1 sola vida (muerte instantánea), así que el slot "vidas" del HUD se reutiliza para mostrar los grazes acumulados, la métrica relevante.
- **No: HUD DOM externo.** Todo se dibuja sobre el canvas; no hay elementos DOM externos que requieran null-checks. El HUD React recibe valores vía eventos custom.

---

## Identified risks

| Riesgo                                           | Mitigación                                                                                                                                                                            |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rendimiento con cientos de balas simultáneas     | Limitar el nº máximo de balas activas (p.ej. 800); eliminar balas fuera del canvas cada frame; usar `arc` simple sin sombras caras en el peor caso.                                   |
| Salto de dificultad tras reanudar (dt acumulado) | Resetear `state.lastTs = 0` en `resume()` para recalcular el delta en el siguiente frame.                                                                                             |
| Hitbox demasiado punitiva o demasiado indulgente | `HITBOX_R` ajustable como constante; valor inicial 3.5px validado en el smoke test.                                                                                                   |
| Script duplicado en HMR                          | Guard `document.querySelector('script[src*="lluvia-balas"]')` en el `useEffect` de carga.                                                                                             |
| Listener de teclado duplicado tras recargas      | Los listeners se registran una vez por carga del script; el guard anterior evita doble carga. En `destroy()` se cancela el RAF; los listeners quedan inertes al no haber loop activo. |
| `Shift` capturado por el navegador o atajos      | Usar `e.key === "Shift"` directamente; no requiere `preventDefault` para focus.                                                                                                       |

---

## What is **not** in this spec

- Disparo del jugador y destrucción de enemigos (Variante 2 — Boss Rush).
- Jefes con fases y barra de vida.
- Power-ups, bombas o vidas extra.
- Controles táctiles.
- Sonido.
- Tabla de patrones editable o niveles diseñados a mano.

Cada uno, si llega, va en su propio spec.
