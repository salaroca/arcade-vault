# SPEC — Integración del juego Flipper Neón en canvas con leaderboard (Variante 2: Fiebre 90 contrarreloj)

> **Status:** Draft
> **Depends on:** SPEC 05, SPEC 06
> **Date:** 2026-12-08
> **Objective:** Crear desde cero un pinball contrarreloj (`flipper-neon`) en canvas landscape 800×600: 90 segundos, bolas ilimitadas con penalización de tiempo, misiones encadenadas que suman segundos, combos y modo FIEBRE; integrarlo en la plataforma Next.js siguiendo el patrón de SPEC 05/08 y conectarlo al leaderboard de Supabase de SPEC 06.

---

## Scope

**In:**

- Añadir entrada `id: "flipper-neon"` en `app/data/games.ts` y registrar el id en el `Set` `IMPLEMENTED`.
- Crear `public/games/flipper-neon/game.js` desde cero: mesa vertical centrada en un canvas landscape 800×600, con paneles laterales dibujados en el propio canvas (izquierda: reloj, combo y FIEBRE; derecha: misión actual y progreso).
- Mecánica contrarreloj: **90 s** de partida, **bolas ilimitadas** con auto-lanzador; cada desagüe resta **5 s**. La partida termina cuando el reloj llega a 0.
- **Misiones** encadenadas que, al completarse, suman **+10 s** y suben el multiplicador (x1 → x5).
- **Combo**: impactos encadenados en menos de 1,5 s aumentan un factor `1 + 0,1·n` (máx. ×2).
- **Modo FIEBRE**: al alcanzar x5, 10 s en los que todo puntúa ×2 y la mesa parpadea en neón; al terminar, el multiplicador vuelve a x3.
- Elementos de mesa: 2 flippers, 3 pop bumpers, 2 slingshots, 3 blancos abatibles, 1 rampa (bucle de un solo sentido con sensor de entrada y salida) y 1 spinner.
- Modificar `app/juego/[id]/jugar/GamePlayer.tsx` para cargar el canvas real en modo landscape (llena el CRT, igual que Asteroides/Arkanoid).
- Corregir `avControls(id)` para que los ids con guion resuelvan a `window.AV_FLIPPER_NEON`.
- Conectar PAUSA, game-over y restart vía `window.AV_FLIPPER_NEON` y eventos `av:gameover`, `av:scoreupdate`, `av:livesupdate`, `av:levelupdate`.
- Configuración de `TouchControls` y cover art CSS `.cover-flipper-neon`.
- Leaderboard filtrado por `"flipper-neon"` en `/juego/flipper-neon`.

**Out of scope:**

- Modo clásico de 3 bolas (cubierto por la Variante 1).
- Multibola.
- TILT / nudge.
- Sonido y música.
- Misiones configurables desde fuera del `game.js`.
- Paginación del leaderboard.

---

## Data model

No se introducen nuevas estructuras persistentes. Reutiliza la tabla `scores` y `lib/supabase/scores.ts` creados en SPEC 06. El campo `game` tomará el valor `"flipper-neon"`.

**Estado interno de `game.js`** (IIFE; solo `window.AV_FLIPPER_NEON` es global):

```js
// Dimensiones y canvas
const W = 800, H = 600;                       // canvas landscape 4:3
const TABLE_X = 220, TABLE_W = 360;           // mesa centrada: x ∈ [220, 580]
const canvas = document.getElementById("av-flipper-neon-canvas");
const ctx = canvas?.getContext("2d");

// Física (coordenadas absolutas del canvas)
const GRAVITY = 1000, BALL_R = 8, MAX_SPEED = 1500, SUBSTEPS = 4, WALL_RESTITUTION = 0.55;
const FLIPPER_LEN = 62, FLIPPER_W = 7, FLIPPER_REST = 0.5, FLIPPER_UP = -0.45, FLIPPER_SPEED = 18;
const flippers = [
  { side: "L", px: 330, py: 545, angle: FLIPPER_REST, omega: 0, pressed: false },
  { side: "R", px: 470, py: 545, angle: FLIPPER_REST, omega: 0, pressed: false },
];
const bumpers = [ { x: 350, y: 200, r: 18 }, { x: 450, y: 200, r: 18 }, { x: 400, y: 270, r: 18 } ];
const targets = [/* 3 blancos abatibles en la pared izquierda de la mesa */];
const ramp = { entry: { x: 540, y: 300 }, exit: { x: 260, y: 140 }, travelMs: 700 }; // bucle animado
const spinner = { x: 270, y: 330, spins: 0 };

// Bola
let ball = { x: 565, y: 560, vx: 0, vy: 0, inRamp: false, rampT: 0 };

// Tiempo
const START_TIME = 90_000;     // ms
const DRAIN_PENALTY = 5_000;   // ms
const MISSION_BONUS = 10_000;  // ms
let timeLeft = START_TIME;

// Puntuación
let score = 0;
let multiplier = 1;            // 1..5 → av:livesupdate (slot "Vidas" del HUD)
let combo = 0;                 // impactos encadenados
let lastHitTs = 0;             // ventana de combo 1500 ms
let feverUntil = 0;            // timestamp fin de FIEBRE

// Misiones (cíclicas)
const MISSIONS = [
  { id: "bumpers", label: "GOLPEA 10 BUMPERS",    goal: 10 },
  { id: "targets", label: "DERRIBA LOS 3 BLANCOS", goal: 3 },
  { id: "ramp",    label: "SUBE LA RAMPA 2 VECES", goal: 2 },
  { id: "spinner", label: "GIRA EL SPINNER x20",   goal: 20 },
];
let missionIndex = 0;          // 0..n → av:levelupdate con level = missionIndex + 1
let missionProgress = 0;

// Control
let state = "play";            // 'play' | 'relaunch' | 'gameover'
let isPaused = false, animId = null, lastTs = 0, _gameOverFired = false;
```

**Tabla de puntuación** (todos los valores se multiplican por `multiplier × comboFactor × (fiebre ? 2 : 1)`):

| Elemento          | Base  | Progreso de misión       |
| ----------------- | ----- | ------------------------ |
| Slingshot         | 10    | —                        |
| Pop bumper        | 100   | `bumpers` +1             |
| Blanco abatible   | 250   | `targets` +1             |
| Rampa completada  | 1.000 | `ramp` +1                |
| Vuelta de spinner | 25    | `spinner` +1             |
| Misión completada | 5.000 | +10 s, `multiplier` +1   |

`comboFactor = 1 + 0.1 * min(combo, 10)`; `combo` se reinicia si pasan más de 1.500 ms sin impacto o si la bola cae por el desagüe.

---

## Implementation plan

### Paso 1 — Entrada en `games.ts`

Añadir al array `GAMES` (al final, tras `frogger`):

```ts
{
  id: "flipper-neon",
  title: "FLIPPER NEÓN",
  short: "90 segundos de pinball a contrarreloj: combos, misiones y FIEBRE.",
  long: "El reloj de la mesa corre hacia atrás y cada bola perdida te roba cinco segundos. Encadena bumpers, completa misiones para arañar tiempo extra y lleva el multiplicador a x5 para desatar la FIEBRE de neón. Cuando el contador llega a cero, solo queda tu puntuación.",
  cat: "ARCADE",
  cover: "cover-flipper-neon",
  color: "magenta",
  best: 0,
  plays: "0",
}
```

Y en el set de implementados:

```ts
export const IMPLEMENTED = new Set(["asteroides", "tetris", "arkanoid", "serpentina", "frogger", "flipper-neon"]);
```

Verificar: `grep '"flipper-neon"' app/data/games.ts` devuelve **dos** coincidencias.

### Paso 2 — Assets públicos y cover art CSS

**2a — Crear la carpeta del juego** (sin assets binarios; todo con primitivas de canvas):

```bash
mkdir -p public/games/flipper-neon
touch public/games/flipper-neon/game.js
```

Verificar: `public/games/flipper-neon/game.js` existe.

**2b — Cover art CSS** — Añadir antes de `/* ===== detail screen ===== */` en `app/globals.css`. Variante contrarreloj: mismos bumpers y flippers que el diseño base más un arco de "reloj" cian:

```css
.cover-flipper-neon {
  background: radial-gradient(ellipse at 50% 20%, #2a0033 0%, #0a0010 70%);
  position: relative;
  overflow: hidden;
}
.cover-flipper-neon::after {
  content: "";
  position: absolute;
  inset: 0;
  background:
    radial-gradient(circle at 50% 42%, transparent 0 26%, var(--cyan) 26.5% 28%, transparent 28.5%),
    radial-gradient(circle at 38% 34%, var(--magenta) 0 6%, transparent 6.5%),
    radial-gradient(circle at 62% 34%, var(--magenta) 0 6%, transparent 6.5%),
    radial-gradient(circle at 50% 50%, var(--yellow) 0 6%, transparent 6.5%),
    radial-gradient(circle at 57% 70%, var(--ink) 0 2.5%, transparent 3%);
  filter: drop-shadow(0 0 8px rgba(0, 245, 255, 0.45));
}
.cover-flipper-neon::before {
  content: "";
  position: absolute;
  left: 20%;
  right: 20%;
  bottom: 8%;
  height: 16%;
  background:
    linear-gradient(160deg, transparent 42%, var(--magenta) 42% 58%, transparent 58%) left / 46% 100% no-repeat,
    linear-gradient(20deg, transparent 42%, var(--magenta) 42% 58%, transparent 58%) right / 46% 100% no-repeat;
  filter: drop-shadow(0 0 6px var(--magenta));
}
```

Verificar: la card en `/biblioteca` muestra el cover con bumpers, flippers y el anillo cian.

### Paso 3 — Crear `public/games/flipper-neon/game.js`

Archivo nuevo, vanilla JS en IIFE. Estructura obligatoria:

```js
(() => {
  // ── a) Canvas id + null-check defensivo ──
  const canvas = document.getElementById("av-flipper-neon-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  // ── constantes y estado (ver Data model) ──

  // ── b) Input: ←/Z flipper izq., →/M flipper der.; sin plunger (auto-lanzador) ──
  function onKeyDown(e) { /* pressed = true; preventDefault en flechas y espacio */ }
  function onKeyUp(e)   { /* pressed = false */ }
  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("keyup", onKeyUp);

  // ── c) Física: idéntica a la base (dt fijo 1/240 s, círculo-segmento, flipper capsule
  //       con velocidad de superficie). La rampa es un "túnel" animado: al cruzar el sensor
  //       de entrada con vy < -300, ball.inRamp = true y la bola se interpola por una curva
  //       Bézier hasta la salida en ramp.travelMs; al terminar, addHit(1000, "ramp").

  // ── d) Puntuación ──
  function addHit(base, missionKey) {
    const now = performance.now();
    combo = now - lastHitTs < 1500 ? combo + 1 : 0;
    lastHitTs = now;
    const fever = now < feverUntil ? 2 : 1;
    score += Math.round(base * multiplier * (1 + 0.1 * Math.min(combo, 10)) * fever);
    window.dispatchEvent(new CustomEvent("av:scoreupdate", { detail: { score } }));
    if (missionKey === MISSIONS[missionIndex % MISSIONS.length].id) advanceMission();
  }
  function advanceMission() {
    missionProgress += 1;
    if (missionProgress < MISSIONS[missionIndex % MISSIONS.length].goal) return;
    missionProgress = 0;
    missionIndex += 1;
    timeLeft += MISSION_BONUS;
    score += 5000 * multiplier;
    multiplier = Math.min(5, multiplier + 1);
    if (multiplier === 5) startFever();
    emitHud();
  }
  function startFever() {
    feverUntil = performance.now() + 10_000;
    // al expirar (comprobado en step): multiplier = 3; emitHud();
  }
  function emitHud() {
    window.dispatchEvent(new CustomEvent("av:scoreupdate", { detail: { score } }));
    window.dispatchEvent(new CustomEvent("av:livesupdate", { detail: { lives: multiplier } }));
    window.dispatchEvent(new CustomEvent("av:levelupdate", { detail: { level: missionIndex + 1 } }));
  }

  // ── e) Desagüe y fin por tiempo ──
  function drainBall() {
    timeLeft = Math.max(0, timeLeft - DRAIN_PENALTY);
    combo = 0;
    state = "relaunch";      // 600 ms después: bola al carril y auto-lanzamiento a 1100 px/s
  }
  function endGame() {
    state = "gameover";
    if (!_gameOverFired) {
      _gameOverFired = true;
      window.dispatchEvent(new CustomEvent("av:gameover", { detail: { score } }));
    }
  }

  // ── f) Loop: el reloj solo descuenta si !isPaused ──
  function loop(ts) {
    const frame = Math.min(0.033, (ts - lastTs) / 1000 || 0);
    lastTs = ts;
    if (!isPaused && state !== "gameover") {
      timeLeft -= frame * 1000;
      if (timeLeft <= 0) { timeLeft = 0; endGame(); }
      else { const dt = frame / SUBSTEPS; for (let i = 0; i < SUBSTEPS; i++) step(dt); }
    }
    draw(); // mesa + paneles laterales: reloj MM:SS.d (rojo < 10 s), combo, barra FIEBRE,
            // misión actual con progreso; overlay "TIEMPO" al terminar
    animId = requestAnimationFrame(loop);
  }

  // ── g) init / API de ventana ──
  function init() {
    score = 0; multiplier = 1; combo = 0; feverUntil = 0;
    missionIndex = 0; missionProgress = 0; timeLeft = START_TIME;
    _gameOverFired = false; isPaused = false;
    resetTable(); launchBall(); state = "play";
    emitHud();
    if (animId) cancelAnimationFrame(animId);
    lastTs = performance.now();
    animId = requestAnimationFrame(loop);
  }

  window.AV_FLIPPER_NEON = {
    pause()   { isPaused = true; },
    resume()  {
      // desplazar timestamps absolutos (feverUntil, lastHitTs) para que la pausa no los consuma
      isPaused = false; lastTs = performance.now();
    },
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

Reglas de implementación:

- **Reloj basado en dt del loop**, no en `setInterval`, para que la PAUSA lo congele de forma exacta.
- **Timestamps absolutos** (`feverUntil`, `lastHitTs`) se desplazan en `resume()` con la duración de la pausa.
- La zona fuera de la mesa (x < 220 y x > 580) es solo UI: la física no la usa.

Verificar: `node --check public/games/flipper-neon/game.js` sin errores de sintaxis.

### Paso 4 — Declaración de tipo global en `GamePlayer.tsx`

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

- **5a — Variable de detección:**

  ```ts
  const isFlipperNeon = id === "flipper-neon";
  ```

- **5b — `useEffect` de carga del script:**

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

- **5c — `useEffect` de eventos:** sin código nuevo; el listener genérico se activa con `implemented === true`. En esta variante el slot "Vidas" muestra el **multiplicador** (x1–x5 como corazones) y el slot "Nivel" la **misión** actual — mapeo intencional documentado con un comentario junto al de Tetris:

  ```ts
  // flipper-neon (Fiebre 90) emite av:livesupdate con detail.lives = multiplicador (no tiene
  // vidas) y av:levelupdate con detail.level = nº de misión. Mapeo intencional, no corregir.
  ```

- **5d / 5e — `togglePause` y `handleRestart`:** usan `avControls(id)`; corregir el helper para ids con guion:

  ```ts
  function avControls(id: string): AVGameControls | undefined {
    return (window as unknown as Record<string, AVGameControls | undefined>)[
      `AV_${id.toUpperCase().replace(/-/g, "_")}`
    ];
  }
  ```

- **5f — Canvas en JSX:** landscape 800×600, llena el CRT (rama por defecto de estilo, sin modificador de `.crt`). Solo cambia el id:

  ```tsx
  id={
    isTetris ? "av-tetris-canvas"
    : isArkanoid ? "av-arkanoid-canvas"
    : isSerpentina ? "av-serpentina-canvas"
    : isFlipperNeon ? "av-flipper-neon-canvas"
    : "av-game-canvas"
  }
  // width/height: la rama por defecto (800×600) ya es correcta.
  // style: la rama por defecto { position: "absolute", inset: 0, width: "100%", height: "100%" }.
  ```

- **5g — Ticker de score demo:** sin cambios (condicionado por `implemented`).

- **5h — `TouchControls`:** en `GAME_CONFIGS`:

  ```ts
  "flipper-neon": {
    up: null,
    down: null,
    left: k("ArrowLeft", "ArrowLeft", "◣"),
    right: k("ArrowRight", "ArrowRight", "◢"),
    a: null,
    b: null,
  },
  ```

Verificar: `tsc --noEmit` sin errores.

### Paso 6 — Tabla `scores` en Supabase

```sql
INSERT INTO games (id, title)
VALUES ('flipper-neon', 'FLIPPER NEÓN')
ON CONFLICT (id) DO NOTHING;
```

Verificar: `SELECT * FROM games WHERE id = 'flipper-neon';` devuelve la fila.

### Paso 7 — Smoke test

1. Arrancar `next dev`.
2. `/biblioteca` — la card de Flipper Neón aparece con el cover CSS.
3. Navegar a `/juego/flipper-neon/jugar`.
4. El canvas 800×600 llena el CRT: mesa centrada, reloj 01:30.0 a la izquierda y la primera misión a la derecha.
5. La bola se lanza sola; ←/Z y →/M accionan los flippers.
6. Golpear bumpers encadenados muestra el contador de combo y el score del HUD React sube en tiempo real.
7. Completar "GOLPEA 10 BUMPERS" suma +10 s, el multiplicador pasa a x2 (slot "Vidas") y la misión 2 aparece (slot "Nivel").
8. Perder la bola resta 5 s y la bola se relanza automáticamente.
9. Llegar a x5 activa FIEBRE durante 10 s (mesa parpadeante, puntos ×2); al terminar el multiplicador queda en x3.
10. PAUSA congela bola **y reloj**; REANUDAR continúa con el mismo tiempo restante.
11. Con el reloj a 0, el modal React aparece con la puntuación de `av:gameover`.
12. "GUARDAR PUNTUACIÓN" escribe en `localStorage.av_scores` y en Supabase `scores`.
13. "JUGAR DE NUEVO" reinicia (01:30.0, x1, misión 1) sin recargar la página.
14. El leaderboard lateral muestra las puntuaciones filtradas por `"flipper-neon"`.
15. Los botones táctiles accionan los flippers en móvil.
16. `asteroides`, `tetris`, `arkanoid`, `serpentina` y `frogger` sin regresiones tras el cambio de `avControls`.

---

## Acceptance criteria

- [ ] `GAMES.find(g => g.id === "flipper-neon")` existe en `games.ts` y `IMPLEMENTED.has("flipper-neon")` es `true`.
- [ ] `public/games/flipper-neon/game.js` es accesible en `GET /games/flipper-neon/game.js`.
- [ ] `window.AV_FLIPPER_NEON.pause/resume/restart/destroy` están definidos cuando el juego está cargado.
- [ ] `avControls("flipper-neon")` devuelve `window.AV_FLIPPER_NEON`.
- [ ] El canvas `av-flipper-neon-canvas` (800×600) aparece en el frame CRT ocupándolo por completo.
- [ ] PAUSA congela el loop y el reloj; REANUDAR los restaura sin perder tiempo ni acortar la FIEBRE.
- [ ] Cada desagüe resta 5 s y relanza la bola automáticamente.
- [ ] Completar una misión suma 10 s y sube el multiplicador (máx. x5).
- [ ] Al llegar el reloj a 0, el modal React aparece con la puntuación del evento `av:gameover`, emitido una sola vez.
- [ ] "GUARDAR PUNTUACIÓN" persiste en `localStorage.av_scores` y en Supabase `scores`.
- [ ] "JUGAR DE NUEVO" llama a `restart()` sin recargar la página.
- [ ] `destroy()` elimina los listeners de teclado.
- [ ] El leaderboard lateral muestra puntuaciones filtradas por `"flipper-neon"`.
- [ ] El resto de juegos implementados no presentan regresiones.
- [ ] `tsc --noEmit` no produce errores.
- [ ] `node --check public/games/flipper-neon/game.js` sin errores de sintaxis.

---

## Decisions

- **Sí: `public/` + `<script>` dinámico en lugar de import ESM.** Mismo patrón que SPEC 05/07/08/09; el juego vive aislado y habla con React solo vía `window.AV_FLIPPER_NEON` y eventos custom.
- **Sí: reutilizar la tabla `scores` existente.** Campo `game = "flipper-neon"`; sin tablas nuevas.
- **Sí: leaderboard en la página del juego.** `<Leaderboard game={id} />` ya se renderiza de forma genérica en `app/juego/[id]/page.tsx`.
- **Sí: canvas landscape (800×600) con mesa centrada.** La mesa sigue siendo vertical, pero el modo contrarreloj necesita espacio para reloj, combo y misión siempre visibles; los paneles laterales aprovechan el CRT 4:3 sin modificadores CSS nuevos.
- **Sí: bolas ilimitadas con penalización de tiempo.** Convierte el pinball en partidas de duración acotada (~90–150 s), comparables entre sí en el leaderboard.
- **Sí: multiplicador en el slot "Vidas" y misión en "Nivel".** No hay vidas; se reutilizan los slots existentes del HUD, igual que Tetris mapea nivel a vidas.
- **Sí: corregir `avControls` para ids con guion.** Primer juego con guion que pasa por el helper genérico.
- **Sí: rampa como interpolación animada.** Simular raíles con física real es frágil; un túnel con trayectoria Bézier es determinista y legible.
- **No: plunger manual.** El auto-lanzador evita perder segundos de reloj en el carril.

---

## Identified risks

| Riesgo                                                          | Mitigación                                                                                                            |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Efecto túnel en flippers y paredes                              | dt fijo 1/240 s, clamp a `MAX_SPEED`, corrección de penetración por la normal.                                         |
| La pausa consume tiempo de FIEBRE o rompe el combo              | `resume()` desplaza `feverUntil` y `lastHitTs` con la duración de la pausa; criterio de aceptación específico.          |
| Puntuaciones infladas por bucles bumper-bumper                  | Cooldown de 80 ms por bumper y tope del combo en ×2.                                                                  |
| Partidas infinitas si las misiones dan más tiempo del que cuesta | Las metas de misión escalan ×1,5 en cada ciclo completo de `MISSIONS`.                                                 |
| `avControls` no encuentra `AV_FLIPPER-NEON`                     | Corrección del helper (Paso 5d) y criterio de aceptación.                                                             |
| Slot "Vidas" mostrando corazones para el multiplicador confunde | Comentario explícito en `GamePlayer.tsx` (5c) y el panel izquierdo del canvas rotula "MULT x3".                       |
| Rendimiento del parpadeo FIEBRE en móviles                      | Mesa estática en canvas offscreen; el parpadeo solo cambia `globalAlpha` de una capa de color.                         |

---

## What is **not** in this spec

- Modo clásico de 3 bolas con plunger manual (Variante 1).
- Multibola.
- TILT / nudge.
- Efectos de sonido y música.
- Misiones definidas por datos externos o aleatorias.
- Leaderboard separado por modo.

Cada uno, si llega, va en su propio spec.
