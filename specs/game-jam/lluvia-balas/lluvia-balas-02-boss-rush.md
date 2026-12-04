# SPEC — Integración del juego Lluvia de Balas en canvas con leaderboard (Variante 2 — Boss Rush)

> **Status:** Draft
> **Depends on:** SPEC 05, SPEC 06
> **Date:** 2026-12-04
> **Objective:** Integrar un bullet hell de enfrentamiento contra jefes (`lluvia-balas`) en canvas portrait 450×600, donde el jugador dispara automáticamente hacia arriba mientras esquiva los patrones de un jefe con fases, puntuando por daño infligido y jefes derribados, conectado al leaderboard de Supabase de SPEC 06.

---

## Scope

**In:**

- Añadir entrada `id: "lluvia-balas"` en `app/data/games.ts` y añadirla al `Set` `IMPLEMENTED`.
- Crear `public/games/lluvia-balas/game.js` desde cero con la lógica bullet hell de boss rush: el jugador dispara en automático; un jefe lanza patrones que cambian por fase.
- Hitbox mínima (3–4px) independiente del sprite; modo focus al mantener `Shift` (velocidad reducida + hitbox visible).
- 3 vidas con invulnerabilidad temporal tras recibir impacto.
- Jefe con barra de vida y ≥3 fases; al derribarlo aparece el siguiente jefe más agresivo.
- Modificar `app/juego/[id]/jugar/GamePlayer.tsx` para que, cuando `id === "lluvia-balas"`, cargue el canvas real.
- Conectar PAUSA, game-over y restart al shell React vía `window.AV_LLUVIA_BALAS` y eventos custom.
- Leaderboard filtrado por `"lluvia-balas"` en `/juego/lluvia-balas`.

**Out of scope:**

- Modo de pura supervivencia sin disparo (eso es la Variante 1 — Survival Dodge).
- Controles táctiles / mobile.
- Selección de jefe o modo historia.
- Power-ups de arma / mejoras persistentes.
- Multijugador.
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
const SHOT_COOLDOWN = 90; // ms entre disparos automáticos del jugador
const INVULN_MS = 1500; // invulnerabilidad tras recibir impacto

const state = {
  player: { x: CANVAS_W / 2, y: CANVAS_H - 70 },
  playerBullets: [], // { x, y, vy }
  enemyBullets: [], // { x, y, vx, vy, r, color }
  boss: {
    x: CANVAS_W / 2,
    y: 110,
    hp: 0,
    maxHp: 0,
    phase: 0, // fase actual (0..n)
    pattern: null, // emisor de patrón de la fase
    t: 0, // timer interno de patrón
  },
  bossIndex: 0, // nº de jefe actual (escala dificultad)
  lives: 3,
  invulnUntil: 0, // timestamp hasta el que el jugador es invulnerable
  focus: false,
  keys: {},
  score: 0, // daño infligido + bonus por jefe derribado
  lastShot: 0,
  paused: false,
  animId: null,
  lastTs: 0,
  now: 0, // reloj acumulado del juego
  _gameOverFired: false,
};
```

La puntuación suma `+1` por cada punto de daño infligido al jefe y un bonus (`+5000 * bossIndex`) al derribar cada jefe. El reto crece: cada jefe nuevo tiene más HP y patrones más densos.

---

## Implementation plan

### Paso 1 — Entrada en `games.ts`

Añadir al array `GAMES`:

```ts
{
  id: "lluvia-balas",
  title: "LLUVIA DE BALAS",
  short: "Derriba jefes esquivando sus patrones de proyectiles.",
  long: "Tu núcleo es diminuto y el jefe escupe muros de plasma por fases. Dispara en automático mientras bailas entre las balas con tu hitbox mínima; mantén el foco para la precisión milimétrica. Cada jefe caído desata otro más furioso. ¿Cuántas fases aguantarás con tres vidas?",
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

No hay sprites externos: todo se dibuja con primitivas de canvas (`arc`, `rect`, gradientes radiales). El `game.js` se crea en el Paso 3.

Verificar: `public/games/lluvia-balas/` existe.

**2b — Cover art CSS:**

Añadir la clase `.cover-lluvia-balas` en `app/globals.css`, justo antes del comentario `/* ===== detail screen ===== */`. Diseño: fondo oscuro con un jefe (bloque magenta ancho arriba) escupiendo balas y el núcleo cyan del jugador abajo:

```css
.cover-lluvia-balas {
  background: radial-gradient(ellipse at 50% 25%, #1a0018 0%, #06000a 100%);
  position: relative;
  overflow: hidden;
}
.cover-lluvia-balas::before {
  content: "";
  position: absolute;
  left: 50%;
  top: 14%;
  transform: translateX(-50%);
  width: 46%;
  height: 12%;
  background: linear-gradient(180deg, var(--magenta), #7a0066);
  border-radius: 6px;
  box-shadow:
    0 0 18px var(--magenta),
    0 0 32px rgba(255, 0, 255, 0.4);
}
.cover-lluvia-balas::after {
  content: "";
  position: absolute;
  inset: 0;
  background:
    radial-gradient(circle at 40% 45%, var(--magenta) 0 2px, transparent 3px),
    radial-gradient(circle at 60% 50%, var(--magenta) 0 2px, transparent 3px),
    radial-gradient(circle at 50% 58%, var(--magenta) 0 2px, transparent 3px),
    radial-gradient(circle at 30% 60%, var(--magenta) 0 2px, transparent 3px),
    radial-gradient(circle at 70% 62%, var(--magenta) 0 2px, transparent 3px),
    radial-gradient(circle at 50% 86%, var(--cyan) 0 4px, transparent 6px);
  filter: drop-shadow(0 0 6px rgba(255, 0, 255, 0.5));
}
```

Verificar: la card del juego en `/biblioteca` muestra el cover con el jefe magenta arriba y el núcleo cyan abajo.

### Paso 3 — Crear `public/games/lluvia-balas/game.js`

Crear desde cero. El archivo debe:

**a) Canvas id:**

```js
const canvas = document.getElementById("av-lluvia-balas-canvas");
const ctx = canvas.getContext("2d");
```

**b) Estado y constantes** — Según el Data model anterior.

**c) Control del jugador** — Movimiento con flechas / WASD; modo focus al mantener `Shift`. El disparo es automático (no requiere tecla), por lo que no hay binding de disparo:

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
  state.player.x = Math.max(PLAYER_R, Math.min(CANVAS_W - PLAYER_R, state.player.x));
  state.player.y = Math.max(PLAYER_R, Math.min(CANVAS_H - PLAYER_R, state.player.y));
}
```

**d) Disparo automático del jugador** — Cada `SHOT_COOLDOWN` ms, emite una bala vertical hacia arriba desde la posición del jugador:

```js
function autoShoot() {
  if (state.now - state.lastShot >= SHOT_COOLDOWN) {
    state.lastShot = state.now;
    state.playerBullets.push({ x: state.player.x, y: state.player.y - PLAYER_R, vy: -9 });
  }
}
```

**e) Jefe con fases** — Al iniciar (o derribar al anterior), `spawnBoss(bossIndex)` fija `maxHp` y `hp` escalados por `bossIndex` y resetea `phase = 0`. El jefe divide su vida en ≥3 fases (p.ej. 100%–66%, 66%–33%, 33%–0%); cada umbral cambia el patrón activo. Implementar al menos tres patrones y asignarlos por fase:

- **Fase 0 — Abanico pulsante:** ráfagas periódicas de balas en arco hacia abajo.
- **Fase 1 — Espiral giratoria:** emisor que rota un ángulo fijo por tick disparando balas radiales.
- **Fase 2 — Cortina aleatoria + aimed:** lluvia vertical densa combinada con balas dirigidas a la posición del jugador.

La densidad/velocidad de cada patrón escala con `bossIndex`.

**f) Colisiones** — Tres comprobaciones por frame:

```js
// 1) Balas del jugador contra el jefe
for (const pb of state.playerBullets) {
  if (hitsBoss(pb)) {
    state.boss.hp -= 1;
    state.score += 1;
    pb.dead = true;
    window.dispatchEvent(new CustomEvent("av:scoreupdate", { detail: { score: state.score } }));
    if (state.boss.hp <= 0) onBossDown();
  }
}

// 2) Balas del jefe contra la hitbox del jugador (si no es invulnerable)
if (state.now >= state.invulnUntil) {
  for (const b of state.enemyBullets) {
    const d = Math.hypot(b.x - state.player.x, b.y - state.player.y);
    if (d < b.r + HITBOX_R) {
      takeHit();
      break;
    }
  }
}
```

`takeHit()` resta una vida, activa invulnerabilidad (`state.invulnUntil = state.now + INVULN_MS`), limpia las balas enemigas cercanas y, si `lives <= 0`, dispara game-over.

`onBossDown()` suma el bonus (`state.score += 5000 * (state.bossIndex + 1)`), incrementa `state.bossIndex` y llama a `spawnBoss`.

**g) Game-over + eventos HUD en tiempo real:**

```js
// En takeHit(), cuando lives <= 0:
if (state.lives <= 0 && !state._gameOverFired) {
  state._gameOverFired = true;
  state.paused = true;
  window.dispatchEvent(new CustomEvent("av:gameover", { detail: { score: state.score } }));
}

// Al cambiar las vidas:
window.dispatchEvent(new CustomEvent("av:livesupdate", { detail: { lives: state.lives } }));
```

**h) Render** — Fondo oscuro; jefe con barra de vida sobre su sprite; balas del jefe como círculos con glow magenta; balas del jugador como trazos cyan; jugador con `PLAYER_R`, parpadeando mientras es invulnerable. En modo focus, dibujar el punto blanco de radio `HITBOX_R` en el centro del jugador.

**i) Loop con delta-time y API de ventana:**

```js
function loop(ts) {
  if (!state.lastTs) state.lastTs = ts;
  const dt = ts - state.lastTs;
  state.lastTs = ts;
  if (!state.paused) {
    state.now += dt;
    movePlayer();
    autoShoot();
    update(dt);
    render();
  }
  state.animId = requestAnimationFrame(loop);
}

function initGame() {
  state.player = { x: CANVAS_W / 2, y: CANVAS_H - 70 };
  state.playerBullets = [];
  state.enemyBullets = [];
  state.bossIndex = 0;
  state.lives = 3;
  state.invulnUntil = 0;
  state.focus = false;
  state.score = 0;
  state.lastShot = 0;
  state.paused = false;
  state.lastTs = 0;
  state.now = 0;
  state._gameOverFired = false;
  spawnBoss(0);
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

- **5f** Canvas en JSX — 450×600 (portrait, ratio 3:4). Se centra horizontalmente dentro del CRT landscape con `height: 100%` y `width: 56.25%` (derivado: `(3/4) / (4/3) = 9/16 = 56.25%`):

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
2. Navegar a `/biblioteca` — verificar que la card de Lluvia de Balas muestra cover magenta con jefe arriba y núcleo cyan abajo.
3. Navegar a `/juego/lluvia-balas/jugar`.
4. Verificar que el canvas portrait aparece centrado en el CRT con el jefe y su barra de vida.
5. El jugador dispara en automático hacia arriba; mover con flechas/WASD; mantener `Shift` reduce velocidad y muestra la hitbox.
6. Las balas del jugador reducen la vida del jefe y suman puntos (HUD de score).
7. Al cruzar un umbral de vida, el jefe cambia de patrón (fase).
8. Recibir un impacto resta una vida (HUD de vidas) y da invulnerabilidad temporal con parpadeo.
9. PAUSA congela el loop; REANUDAR lo restaura sin salto de dificultad.
10. Al perder las 3 vidas, el modal React aparece con la puntuación real (daño + bonus de jefes).
11. "GUARDAR PUNTUACIÓN" escribe en `localStorage.av_scores` y en Supabase `scores`.
12. "JUGAR DE NUEVO" reinicia sin recargar la página.
13. El leaderboard lateral muestra las puntuaciones filtradas por `"lluvia-balas"`.
14. Los juegos `asteroides`, `tetris`, `arkanoid` y `serpentina` no presentan regresiones.

---

## Acceptance criteria

- [ ] `GAMES.find(g => g.id === "lluvia-balas")` existe en `games.ts` y `IMPLEMENTED` incluye `"lluvia-balas"`.
- [ ] `public/games/lluvia-balas/game.js` es accesible en `GET /games/lluvia-balas/game.js`.
- [ ] `window.AV_LLUVIA_BALAS.pause/resume/restart/destroy` están definidos cuando el juego está cargado.
- [ ] El canvas `av-lluvia-balas-canvas` (450×600) aparece centrado en el CRT (`width: 56.25%`).
- [ ] El jugador se mueve con flechas y WASD y queda confinado al canvas.
- [ ] El jugador dispara en automático hacia arriba sin pulsar ninguna tecla.
- [ ] Mantener `Shift` activa el modo focus: velocidad reducida y punto de hitbox visible.
- [ ] La hitbox real (`HITBOX_R`) es mucho menor que el sprite visible (`PLAYER_R`).
- [ ] El jefe tiene barra de vida y cambia de patrón al cruzar umbrales de fase (≥3 fases).
- [ ] Derribar un jefe suma el bonus y hace aparecer uno más agresivo.
- [ ] Recibir impacto resta una vida y otorga invulnerabilidad temporal (`INVULN_MS`) con parpadeo.
- [ ] PAUSA congela el loop; REANUDAR lo restaura sin salto de `dt`.
- [ ] Al perder las 3 vidas, el modal React aparece con la puntuación del evento `av:gameover`.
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
- **Sí: canvas portrait 450×600 (ratio 3:4).** Un duelo contra jefe tipo danmaku es vertical: el jefe ocupa la franja superior y el jugador maniobra abajo. Portrait centrado en el CRT con `width: 56.25%`, análogo al patrón portrait de Tetris.
- **Sí: disparo automático del jugador.** Reduce la carga de teclas (solo mover + focus) y mantiene el foco en esquivar, no en machacar una tecla de disparo. Simplifica los controles dentro del shell.
- **Sí: puntuación por daño infligido + bonus por jefe.** Premia tanto la precisión del disparo como la supervivencia prolongada; el bonus escalado por `bossIndex` crea una curva de puntuación clara para el leaderboard.
- **Sí: `av:livesupdate` reporta las 3 vidas reales.** A diferencia de la Variante 1 (1 vida, slot reutilizado para grazes), aquí el slot "vidas" del HUD muestra las vidas literales del jugador.
- **No: HUD DOM externo.** Todo se dibuja sobre el canvas (incluida la barra de vida del jefe); no hay elementos DOM externos que requieran null-checks. El HUD React recibe valores vía eventos custom.

---

## Identified risks

| Riesgo                                                | Mitigación                                                                                                                                             |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Rendimiento con muchas balas (jugador + jefe)         | Limitar el nº máximo de balas activas por bando; eliminar balas fuera del canvas cada frame; marcar `dead` y compactar arrays una vez por frame.       |
| Salto de dificultad tras reanudar (dt acumulado)      | Resetear `state.lastTs = 0` en `resume()`; `state.now` solo avanza cuando `!paused`.                                                                   |
| Fase del jefe no cambia correctamente en los umbrales | Calcular la fase a partir de `hp/maxHp` y comparar con el valor anterior; cambiar patrón solo en la transición de fase.                                |
| Jugador "atrapado" sin invulnerabilidad justa         | `INVULN_MS` de 1.5s + limpieza de balas cercanas en `takeHit()` evita muertes encadenadas por un enjambre.                                             |
| Script duplicado en HMR                               | Guard `document.querySelector('script[src*="lluvia-balas"]')` en el `useEffect` de carga.                                                              |
| Listener de teclado duplicado tras recargas           | Los listeners se registran una vez por carga del script; el guard anterior evita doble carga. En `destroy()` se cancela el RAF y el loop queda inerte. |

---

## What is **not** in this spec

- Modo de pura supervivencia sin disparo (Variante 1 — Survival Dodge).
- Selección de jefe o modo historia con escenas.
- Power-ups de arma o mejoras persistentes.
- Bombas / pantallas de limpieza (clear bombs).
- Controles táctiles.
- Sonido.

Cada uno, si llega, va en su propio spec.
