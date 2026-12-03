# SPEC 09 — Integración del juego Serpentina en canvas con leaderboard

> **Status:** Implementado
> **Depends on:** SPEC 05, SPEC 06, SPEC 08
> **Date:** 2026-12-03
> **Objective:** Implementar el juego Snake clásico (`serpentina`) con sprites de frutas en canvas 480×480, integrarlo en la plataforma Next.js siguiendo el patrón de SPEC 05/08, y conectarlo al leaderboard de Supabase de SPEC 06.

---

## Scope

**In:**

- Añadir `"serpentina"` al `Set` `IMPLEMENTED` en `app/data/games.ts` (la entrada en `GAMES` ya existe).
- Copiar `references/source-assets/snake-assets/` (sprites.js + fruits.png) a `public/games/serpentina/` y ajustar la ruta de la imagen.
- Crear `public/games/serpentina/game.js` desde cero con la lógica clásica de Snake.
- Modificar `app/juego/[id]/jugar/GamePlayer.tsx` para que, cuando `id === "serpentina"`, cargue el canvas real.
- Conectar PAUSA, game-over y restart al shell React via `window.AV_SERPENTINA` y eventos custom.
- Leaderboard filtrado por `"serpentina"` en `/juego/serpentina`.

**Out of scope:**

- Controles táctiles / swipe.
- Modos de dificultad seleccionables por el usuario.
- Frutas bonus con timer (todo el spec usa una única fruta aleatoria a la vez).
- Tabla de obstáculos o paredes adicionales.
- Sonido.

---

## Data model

```js
// Estado interno de game.js
const state = {
  snake: [{ x, y }], // array de celdas, head en [0]
  dir: { x: 1, y: 0 }, // dirección actual
  nextDir: { x: 1, y: 0 }, // dirección encolada (evita giro 180° inmediato)
  fruit: { x, y, key }, // posición en grid + clave de SPRITE_ATLAS.fruits
  score: 0,
  speed: 150, // ms entre ticks (reduce 2ms por fruta comida, mínimo 60ms)
  animId: null,
  _gameOverFired: false,
};

// Dimensiones fijas
const COLS = 20,
  ROWS = 20; // grilla 20×20
const CELL = 24; // px por celda (20×24 = 480px)
const CANVAS_SIZE = 480; // id: "av-serpentina-canvas"

// Sprite atlas (definido en sprites.js, cargado antes que game.js)
// window.SPRITE_ATLAS.fruits → mapa de frutas
// Imagen cargada en game.js: new Image() → '/games/serpentina/fruits.png'
```

---

## Implementation plan

### Paso 1 — Actualizar `IMPLEMENTED` en `games.ts`

Añadir `"serpentina"` al `Set` `IMPLEMENTED`:

```ts
export const IMPLEMENTED = new Set(["asteroides", "tetris", "arkanoid", "serpentina"]);
```

La entrada en `GAMES` ya existe; no modificarla.

Verificar: `grep '"serpentina"' app/data/games.ts` devuelve la línea de IMPLEMENTED.

### Paso 2 — Assets públicos

**2a — Copiar y ajustar sprites:**

```bash
mkdir -p public/games/serpentina
cp references/source-assets/snake-assets/fruits.png public/games/serpentina/fruits.png
cp references/source-assets/snake-assets/sprites.js public/games/serpentina/sprites.js
```

Editar `public/games/serpentina/sprites.js`: cambiar la ruta de la imagen de `'snake-assets/fruits.png'` a `'/games/serpentina/fruits.png'`.

Verificar: `public/games/serpentina/fruits.png` y `public/games/serpentina/sprites.js` existen.

**2b — Cover art CSS:**

La clase `.cover-snake` probablemente ya existe en `app/globals.css` (serpentina usó ese cover desde el MVP). Si no existe, añadirla antes de `/* ===== detail screen ===== */`:

```css
.cover-snake {
  background: radial-gradient(ellipse at 50% 60%, #001a0d 0%, #000d07 100%);
  position: relative;
  overflow: hidden;
}
.cover-snake::before {
  content: "";
  position: absolute;
  inset: 0;
  background:
    repeating-linear-gradient(
      0deg,
      transparent 0px,
      transparent 22px,
      rgba(0, 245, 100, 0.06) 22px,
      rgba(0, 245, 100, 0.06) 23px
    ),
    repeating-linear-gradient(
      90deg,
      transparent 0px,
      transparent 22px,
      rgba(0, 245, 100, 0.06) 22px,
      rgba(0, 245, 100, 0.06) 23px
    );
}
.cover-snake::after {
  content: "";
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 40%;
  height: 8%;
  background: var(--green);
  border-radius: 999px;
  box-shadow:
    0 0 16px var(--green),
    0 -100% 0 20% var(--green);
  filter: drop-shadow(0 0 10px rgba(0, 245, 100, 0.6));
}
```

Verificar: la card de Serpentina en `/biblioteca` muestra cover verde.

### Paso 3 — Crear `public/games/serpentina/game.js`

Crear desde cero. El archivo debe:

**a) Usar `window.SPRITE_ATLAS`** (definido en `sprites.js`, cargado antes). Cargar la imagen:

```js
const fruitsImg = new Image();
fruitsImg.src = "/games/serpentina/fruits.png";
```

**b) Canvas id:**

```js
const canvas = document.getElementById("av-serpentina-canvas");
const ctx = canvas.getContext("2d");
```

**c) Lógica de Snake:**

- Grilla 20×20, celda 24px.
- La serpiente empieza en el centro (10,10) con longitud 3, dirección derecha.
- Cada `speed` ms: mover cabeza en `nextDir`, comprobar colisión con paredes o cuerpo → game-over; si come fruta → alargar + nueva fruta aleatoria + incrementar score + reducir speed.
- `drawFruit`: usa `ctx.drawImage` con coordenadas de `SPRITE_ATLAS.fruits[key]`.
- `drawSnake`: cuerpo verde neón, cabeza ligeramente más brillante.

**d) Control de dirección:**

```js
document.addEventListener("keydown", (e) => {
  const map = {
    ArrowUp: { x: 0, y: -1 },
    ArrowDown: { x: 0, y: 1 },
    ArrowLeft: { x: -1, y: 0 },
    ArrowRight: { x: 1, y: 0 },
    w: { x: 0, y: -1 },
    s: { x: 0, y: 1 },
    a: { x: -1, y: 0 },
    d: { x: 1, y: 0 },
  };
  const nd = map[e.key];
  if (!nd) return;
  // Evitar giro 180°
  if (nd.x !== -dir.x || nd.y !== -dir.y) nextDir = nd;
});
```

**e) Flag `_gameOverFired` + evento game-over:**

```js
let _gameOverFired = false;

// Cuando se detecta colisión (game-over):
if (!_gameOverFired) {
  _gameOverFired = true;
  window.dispatchEvent(new CustomEvent("av:gameover", { detail: { score } }));
}
```

**f) Eventos HUD en tiempo real:**

```js
// Al comer una fruta:
window.dispatchEvent(new CustomEvent("av:scoreupdate", { detail: { score } }));
// Usar "lives" para mostrar el tamaño de la serpiente:
window.dispatchEvent(new CustomEvent("av:livesupdate", { detail: { lives: snake.length } }));
```

**g) API de ventana + loop:**

```js
let _paused = false;

window.AV_SERPENTINA = {
  pause() {
    _paused = true;
  },
  resume() {
    _paused = false;
  },
  restart() {
    _gameOverFired = false;
    initGame();
  },
  destroy() {
    clearTimeout(tickTimer);
    cancelAnimationFrame(animId);
  },
};

initGame();
```

Verificar: `node --check public/games/serpentina/game.js` sin errores de sintaxis.

### Paso 4 — Declaración de tipo global en `GamePlayer.tsx`

Añadir al bloque `declare global`:

```ts
AV_SERPENTINA?: {
  pause(): void;
  resume(): void;
  restart(): void;
  destroy(): void;
};
```

### Paso 5 — Rama condicional en `GamePlayer.tsx`

Siguiendo el patrón de `isAsteroides` / `isArkanoid`:

- **5a** `const isSerpentina = id === "serpentina";`

- **5b** `useEffect` de carga de scripts. Cargar primero `sprites.js`, luego `game.js`:

```ts
useEffect(() => {
  if (!isSerpentina) return;
  if (document.querySelector('script[src*="serpentina"]')) return;
  const s1 = document.createElement("script");
  s1.src = "/games/serpentina/sprites.js";
  s1.onload = () => {
    const s2 = document.createElement("script");
    s2.src = "/games/serpentina/game.js";
    document.body.appendChild(s2);
  };
  document.body.appendChild(s1);
  return () => {
    window.AV_SERPENTINA?.destroy();
    document
      .querySelectorAll('script[src*="serpentina"]')
      .forEach((s) => document.body.removeChild(s));
  };
}, [isSerpentina]);
```

- **5c** `useEffect` de eventos (`av:gameover`, `av:scoreupdate`, `av:livesupdate`).

- **5d** Rama en `togglePause`: `if (isSerpentina) { next ? window.AV_SERPENTINA?.pause() : window.AV_SERPENTINA?.resume(); }`

- **5e** Rama en `handleRestart`: `if (isSerpentina) window.AV_SERPENTINA?.restart();`

- **5f** Canvas en JSX — 480×480 (cuadrado); se centra dentro del CRT landscape con `height: "100%"` y `width: "75%"` (derivado: 480/480 = 1:1; en CRT 4:3 → 600/800 = 75%):

```tsx
{isAsteroides || isTetris || isArkanoid || isSerpentina ? (
  <canvas
    id={
      isTetris ? "av-tetris-canvas"
      : isArkanoid ? "av-arkanoid-canvas"
      : isSerpentina ? "av-serpentina-canvas"
      : "av-game-canvas"
    }
    width={isTetris ? 300 : isSerpentina ? 480 : 800}
    height={isTetris || isSerpentina ? 480 : 600}
    style={
      isTetris
        ? { position:"absolute", top:0, bottom:0, left:"50%", transform:"translateX(-50%)", height:"100%", width:"37.5%", display:"block" }
      : isSerpentina
        ? { position:"absolute", top:0, bottom:0, left:"50%", transform:"translateX(-50%)", height:"100%", width:"75%", display:"block" }
      : { position:"absolute", inset:0, width:"100%", height:"100%", display:"block" }
    }
  />
) : (
  /* placeholder existente */
)}
```

- **5g** Añadir `isSerpentina` a las dos condiciones que frenan el ticker de score y el cálculo de nivel.

Verificar: `tsc --noEmit` sin errores.

### Paso 6 — Supabase: registro en tabla `games`

La tabla `scores` ya existe (SPEC 06). Insertar el registro:

```sql
INSERT INTO games (id, title)
VALUES ('serpentina', 'SERPENTINA')
ON CONFLICT (id) DO NOTHING;
```

Verificar: `SELECT * FROM games WHERE id = 'serpentina'` devuelve la fila.

### Paso 7 — Smoke test

1. Arrancar `next dev`.
2. Navegar a `/biblioteca` — verificar que la card de Serpentina muestra cover verde.
3. Navegar a `/juego/serpentina/jugar`.
4. Verificar que el canvas aparece centrado en el CRT con la serpiente visible.
5. Mover la serpiente con flechas o WASD.
6. PAUSA congela el loop; REANUDAR lo restaura.
7. Al colisionar con la pared o con sí misma, el modal React aparece con la puntuación real.
8. "GUARDAR PUNTUACIÓN" escribe en `localStorage.av_scores` y en Supabase `scores`.
9. "JUGAR DE NUEVO" reinicia sin recargar la página.
10. El leaderboard lateral muestra las puntuaciones filtradas por `"serpentina"`.
11. Los juegos `asteroides`, `tetris` y `arkanoid` no presentan regresiones.

---

## Acceptance criteria

- [ ] `IMPLEMENTED` incluye `"serpentina"` en `app/data/games.ts`.
- [ ] `public/games/serpentina/game.js` y `sprites.js` existen y la ruta de fruits.png es `/games/serpentina/fruits.png`.
- [ ] `window.AV_SERPENTINA.pause/resume/restart/destroy` están definidos cuando el juego está cargado.
- [ ] El canvas `av-serpentina-canvas` aparece centrado en el CRT (480×480, `width: 75%`).
- [ ] La serpiente responde a flechas y WASD; ignora giros de 180°.
- [ ] Al comer una fruta aparece una nueva fruta aleatoria del sprite atlas.
- [ ] El score aumenta con cada fruta comida y se refleja en el HUD React vía `av:scoreupdate`.
- [ ] PAUSA congela el loop; REANUDAR lo restaura.
- [ ] Al colisionar (pared o cuerpo), el modal React aparece con la puntuación del evento `av:gameover`.
- [ ] "GUARDAR PUNTUACIÓN" persiste en `localStorage.av_scores` y en Supabase `scores`.
- [ ] "JUGAR DE NUEVO" llama a `restart()` sin recargar la página.
- [ ] El leaderboard lateral muestra puntuaciones filtradas por `"serpentina"`.
- [ ] El resto de juegos (`asteroides`, `tetris`, `arkanoid`) no presentan regresiones.
- [ ] `tsc --noEmit` no produce errores.
- [ ] `node --check public/games/serpentina/game.js` sin errores de sintaxis.

---

## Decisions

- **Sí: usar el id `serpentina` existente.** Ya tiene entrada completa en GAMES con título, descripción, cover y color. Solo hay que añadirlo a IMPLEMENTED y crear el canvas.
- **Sí: `public/` + `<script>` dinámico.** `sprites.js` usa `window.SPRITE_ATLAS` como global; convertirlo a ESM requeriría refactorizar el atlas. Mismo motivo que SPEC 05, 07 y 08.
- **Sí: canvas cuadrado 480×480 (20×20 celdas de 24px).** Snake es un juego simétrico; un canvas cuadrado se integra mejor que un canvas rectangular. 480px = 20 celdas × 24px da resolución adecuada.
- **Sí: posicionado con `width: 75%` en el CRT landscape.** Para mantener la proporción 1:1 dentro del CRT 4:3 (derivado: canvas_height/CRT_height = 480/640 ≈ 100%; canvas_width/CRT_width = 480/640 × (4/3)⁻¹ = 75%).
- **Sí: reutilizar tabla `scores` existente.** Campo `game = "serpentina"` para filtrar.
- **Sí: `av:livesupdate` reporta longitud de la serpiente.** Reutiliza el slot "vidas" del HUD React para mostrar el tamaño actual, que es una métrica relevante en Snake.
- **No: frutas bonus ni modos de dificultad.** Fuera de scope; añaden complejidad sin mejorar la integración. Pueden ser una spec separada.
- **No: sonido.** No hay assets de audio disponibles.

---

## Identified risks

| Riesgo                                              | Mitigación                                                                                                         |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `SPRITE_ATLAS` no disponible cuando game.js ejecuta | Cargar `sprites.js` primero en el `useEffect` y crear `game.js` como `s1.onload` callback.                         |
| `fruitsImg` no cargada al primer frame              | Verificar `fruitsImg.complete` antes de `drawImage`; si no está lista, dibujar un rectángulo de color de fallback. |
| KeyDown listener duplicado en HMR                   | Guard `document.querySelector('script[src*="serpentina"]')` en el `useEffect` de carga.                            |
| Canvas 480×480 desbordando el CRT                   | El CRT tiene `overflow: hidden`; `width: 75%` + `height: 100%` garantiza que no desborde horizontalmente.          |

---

## What is **not** in this spec

- Controles táctiles.
- Modos de dificultad (velocidad inicial configurable).
- Frutas especiales o bonus.
- Obstáculos o paredes internas.
- Sonido.
- Tabla de puntuaciones por nivel de dificultad.

Cada uno, si llega, va en su propio spec.
