# SPEC 08 — Integración del juego Arkanoid en canvas con leaderboard

> **Status:** Implementado
> **Depends on:** SPEC 05, SPEC 06, SPEC 07
> **Date:** 2026-12-02
> **Objective:** Integrar el juego Arkanoid (canvas HTML5 vanilla con spritesheet) en la plataforma Next.js, siguiendo el patrón de SPEC 05/07 para la integración canvas y SPEC 06 para el leaderboard.

---

## Scope

**In:**

- Añadir entrada `id: "arkanoid"` en `app/data/games.ts`.
- Copiar `references/started-games/04-arkanoid/game.js`, `levels.js` y `assets/` a `public/games/arkanoid/` con modificaciones mínimas de integración en `game.js`.
- Modificar `app/juego/[id]/jugar/GamePlayer.tsx` para que, cuando `id === "arkanoid"`, cargue el canvas real.
- Conectar PAUSA, game-over y restart del canvas al shell de React via `window.AV_ARKANOID` y eventos custom.
- Dispatch de `av:gameover` tanto en `gameState = 'gameover'` como en `gameState = 'win'`.
- Leaderboard filtrado por `"arkanoid"` en `/juego/arkanoid` (columna derecha, igual que Asteroides y Tetris).

**Out of scope:**

- Controles táctiles / mobile.
- Botones de saltar nivel en la pausa (ya implementados en el canvas; no se replican en el HUD React).
- Integración de otros juegos canvas.
- Paginación del leaderboard.

---

## Data model

No se introducen nuevas estructuras. Reutiliza la tabla `scores` y `lib/supabase/scores.ts` creados en SPEC 06. El campo `game` tomará el valor `"arkanoid"`.

---

## Implementation plan

### Paso 1 — Entrada en `games.ts`

Añadir al array `GAMES`:

```ts
{
  id: "arkanoid",
  title: "ARKANOID",
  short: "Destruye todos los bloques sin perder la pelota.",
  long: "Una paleta digital, una pelota de plasma y un muro de bloques cromáticos. Destruye todo antes de que el vacío se trague tu última vida. Cinco niveles de velocidad creciente te esperan en la cuadrícula.",
  cat: "ARCADE",
  cover: "cover-arkanoid",
  color: "magenta",
  best: 0,
  plays: "0",
}
```

Verificar: `grep '"arkanoid"' app/data/games.ts` devuelve la entrada.

### Paso 2 — Assets públicos y cover art CSS

**2a — Copiar los assets:**

```bash
mkdir -p public/games/arkanoid/assets/sounds
cp references/started-games/04-arkanoid/game.js public/games/arkanoid/game.js
cp references/started-games/04-arkanoid/levels.js public/games/arkanoid/levels.js
cp references/started-games/04-arkanoid/assets/spritesheet.js public/games/arkanoid/assets/spritesheet.js
cp references/started-games/04-arkanoid/assets/spritesheet-breakout.png public/games/arkanoid/assets/spritesheet-breakout.png
cp references/started-games/04-arkanoid/assets/sounds/ball-bounce.mp3 public/games/arkanoid/assets/sounds/ball-bounce.mp3
cp references/started-games/04-arkanoid/assets/sounds/break-sound.mp3 public/games/arkanoid/assets/sounds/break-sound.mp3
```

Verificar: `public/games/arkanoid/game.js` existe.

**2b — Cover art CSS:**

Añadir la clase `.cover-arkanoid` en `app/globals.css`, justo antes del comentario `/* ===== detail screen ===== */`:

```css
.cover-arkanoid {
  background: radial-gradient(ellipse at center, #1a0020 0%, #0a000f 100%);
  position: relative;
  overflow: hidden;
}
.cover-arkanoid::before {
  content: "";
  position: absolute;
  left: 50%;
  bottom: 28%;
  transform: translateX(-50%);
  width: 54%;
  height: 8%;
  background: var(--magenta);
  border-radius: 4px;
  box-shadow: 0 0 12px var(--magenta);
}
.cover-arkanoid::after {
  content: "";
  position: absolute;
  inset: 0;
  background:
    repeating-linear-gradient(
      90deg,
      transparent 0px,
      transparent 60px,
      rgba(255, 0, 255, 0.08) 60px,
      rgba(255, 0, 255, 0.08) 61px
    ),
    repeating-linear-gradient(
      0deg,
      transparent 0px,
      transparent 20px,
      rgba(255, 0, 255, 0.05) 20px,
      rgba(255, 0, 255, 0.05) 21px
    );
  filter: drop-shadow(0 0 8px rgba(255, 0, 255, 0.4));
}
```

Verificar: la card del juego en `/biblioteca` muestra el cover con color magenta.

### Paso 3 — Adaptar `public/games/arkanoid/game.js`

Modificaciones mínimas al game.js original:

**a) Canvas id** — Cambiar:

```js
const canvas = document.getElementById("game");
```

→

```js
const canvas = document.getElementById("av-arkanoid-canvas");
```

**b) Ruta del spritesheet** — La función `loadSpritesheet` en `assets/spritesheet.js` referencia `assets/spritesheet-breakout.png` como ruta relativa. No es necesario cambiar nada en `game.js`; la ruta es relativa al HTML que carga el script, no al JS. En la plataforma, la URL del script será `/games/arkanoid/game.js` y la imagen estará en `/games/arkanoid/assets/spritesheet-breakout.png`. El spritesheet.js usa `new Image()` con una ruta que debe adaptarse. Revisar `assets/spritesheet.js` y actualizar si la ruta es hardcoded.

**c) Almacenar RAF id** — Reemplazar la llamada `requestAnimationFrame(loop)` al final por:

```js
let animId;

loadSpritesheet(() => {
  initPaddle();
  loadLevel(1);
  animId = requestAnimationFrame(loop);
});
```

Y dentro de `loop`:

```js
function loop(timestamp) {
  // ... lógica existente ...
  animId = requestAnimationFrame(loop);
}
```

**d) Flag `_gameOverFired` y dispatch de game-over** — En el bloque `update()` donde se detecta `lives <= 0` y en la condición de victoria (todos los bloques destruidos), añadir el dispatch. Inmediatamente antes de setear `gameState = 'gameover'`:

```js
let _gameOverFired = false;

// En update(), cuando lives <= 0:
gameState = "gameover";
if (!_gameOverFired) {
  _gameOverFired = true;
  window.dispatchEvent(new CustomEvent("av:gameover", { detail: { score } }));
}

// En la condición de victoria (gameState = 'win'):
gameState = "win";
if (!_gameOverFired) {
  _gameOverFired = true;
  window.dispatchEvent(new CustomEvent("av:gameover", { detail: { score } }));
}
```

**e) Eventos de HUD en tiempo real** — En el lugar donde se calcula el score (tras `score += 10` en la colisión de bloques) y cuando cambian las vidas:

```js
window.dispatchEvent(new CustomEvent("av:scoreupdate", { detail: { score } }));
window.dispatchEvent(new CustomEvent("av:livesupdate", { detail: { lives } }));
```

**f) API de ventana** — Al final del archivo, antes de `loadSpritesheet(...)`:

```js
window.AV_ARKANOID = {
  pause() {
    if (!isPaused) isPaused = true;
  },
  resume() {
    if (isPaused) isPaused = false;
  },
  restart() {
    _gameOverFired = false;
    initPaddle();
    loadLevel(1);
    if (animId) cancelAnimationFrame(animId);
    animId = requestAnimationFrame(loop);
  },
  destroy() {
    if (animId) cancelAnimationFrame(animId);
  },
};
```

Verificar: `node --check public/games/arkanoid/game.js` sin errores de sintaxis.

### Paso 4 — Declaración de tipo global en `GamePlayer.tsx`

Añadir al bloque `declare global`:

```ts
AV_ARKANOID?: {
  pause(): void;
  resume(): void;
  restart(): void;
  destroy(): void;
};
```

### Paso 5 — Rama condicional en `GamePlayer.tsx`

Siguiendo exactamente el patrón de `isAsteroides` e `isTetris`:

- **5a** `const isArkanoid = id === "arkanoid";`
- **5b** `useEffect` de carga del script. Cargar primero `levels.js`, luego `assets/spritesheet.js`, luego `game.js` (en ese orden, pues `game.js` depende de `loadSpritesheet` y `LEVELS` definidos en los otros dos).
- **5c** `useEffect` de eventos (`av:gameover`, `av:scoreupdate`, `av:livesupdate`).
- **5d** Rama en `togglePause`: `if (isArkanoid) { next ? window.AV_ARKANOID?.pause() : window.AV_ARKANOID?.resume(); }`.
- **5e** Rama en `handleRestart`: `if (isArkanoid) window.AV_ARKANOID?.restart();`.
- **5f** Canvas en JSX — Arkanoid usa 800×600 (landscape 4:3), igual que Asteroides:

```tsx
{isAsteroides || isTetris || isArkanoid ? (
  <canvas
    id={isTetris ? "av-tetris-canvas" : isArkanoid ? "av-arkanoid-canvas" : "av-game-canvas"}
    width={isTetris ? 300 : 800}
    height={600}
    style={
      isTetris
        ? {
            position: "absolute",
            top: 0, bottom: 0,
            left: "50%",
            transform: "translateX(-50%)",
            height: "100%",
            width: "37.5%",
            display: "block",
          }
        : {
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            display: "block",
          }
    }
  />
) : (
  /* placeholder existente */
)}
```

- **5g** Añadir `isArkanoid` a las dos condiciones que frenan el ticker de score y el cálculo de nivel.

Verificar: `tsc --noEmit` sin errores.

### Paso 6 — Tabla `scores` en Supabase

Ya existe (creada en SPEC 06). Insertar el registro en `games`:

```sql
INSERT INTO games (id, title)
VALUES ('arkanoid', 'ARKANOID')
ON CONFLICT (id) DO NOTHING;
```

### Paso 7 — Smoke test

1. Arrancar `next dev`.
2. Navegar a `/biblioteca` — verificar que la card de Arkanoid aparece con cover art CSS magenta.
3. Navegar a `/juego/arkanoid/jugar`.
4. Verificar que el canvas aparece con los bloques y la paleta.
5. Mover la paleta con el ratón o flechas del teclado.
6. PAUSA congela el juego; REANUDAR lo restaura.
7. Perder todas las vidas — el modal React aparece con la puntuación real del canvas.
8. "GUARDAR PUNTUACIÓN" escribe en `localStorage.av_scores` y en Supabase `scores`.
9. "JUGAR DE NUEVO" reinicia sin recargar la página.
10. El leaderboard lateral muestra las puntuaciones filtradas por `"arkanoid"`.
11. Los juegos `asteroides` y `tetris` no presentan regresiones.

---

## Acceptance criteria

- [ ] `GAMES.find(g => g.id === "arkanoid")` existe en `games.ts`.
- [ ] `public/games/arkanoid/game.js` es accesible en `GET /games/arkanoid/game.js`.
- [ ] `window.AV_ARKANOID.pause/resume/restart/destroy` están definidos cuando el juego está cargado.
- [ ] El juego renderiza los bloques, la paleta y la pelota en el canvas dentro del frame CRT.
- [ ] PAUSA congela el loop; REANUDAR lo restaura.
- [ ] Al perder todas las vidas, el modal React aparece con la puntuación del evento `av:gameover`.
- [ ] Al completar el juego (`win`), el modal React también aparece con la puntuación final.
- [ ] "GUARDAR PUNTUACIÓN" persiste en `localStorage.av_scores` y en Supabase `scores`.
- [ ] "JUGAR DE NUEVO" llama a `restart()` sin recargar la página.
- [ ] El leaderboard lateral muestra las puntuaciones filtradas por `"arkanoid"`.
- [ ] El resto de juegos (`asteroides`, `tetris`) no presentan regresiones.
- [ ] `tsc --noEmit` no produce errores.

---

## Decisions

- **Sí: `public/` + `<script>` dinámico en lugar de import ESM.** `game.js` usa globals y depende de `loadSpritesheet` / `LEVELS` definidos en scripts externos; convertirlo a ESM requeriría refactorizar todo. Mismo motivo que SPEC 05 y SPEC 07.
- **Sí: cargar tres scripts en orden** (`levels.js` → `assets/spritesheet.js` → `game.js`). El juego original tiene tres archivos JS con dependencias secuenciales; se cargan dinámicamente en el `useEffect` respetando ese orden.
- **Sí: reutilizar la tabla `scores` existente.** Ya creada en SPEC 06 con campo `game` para filtrar. No se crea tabla nueva.
- **Sí: leaderboard en la página del juego.** Patrón establecido en SPEC 06; `<Leaderboard game="arkanoid" />` como columna derecha.
- **Sí: canvas landscape (800×600).** Arkanoid usa ratio 4:3 idéntico al canvas de Asteroides; no requiere estilos portrait especiales.
- **Sí: dispatch en `win` además de `gameover`.** Completar todos los niveles también debe registrar la puntuación. El mismo evento `av:gameover` sirve para ambos desenlaces.
- **No: HUD DOM externo.** El HUD de Arkanoid (score, nivel, vidas) se dibuja directamente sobre el canvas; no hay elementos DOM externos que necesiten null-checks. El HUD de React recibe valores via `av:scoreupdate` y `av:livesupdate`.

---

## Identified risks

| Riesgo                                                    | Mitigación                                                                                                                   |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Ruta del spritesheet hardcoded en `assets/spritesheet.js` | Revisar la ruta en ese archivo antes de copiar; ajustar si usa una ruta relativa al HTML en lugar de al script.              |
| Orden de carga de scripts                                 | Cargar `levels.js` y `spritesheet.js` antes de `game.js`; usar callbacks encadenados o carga secuencial en el `useEffect`.   |
| `animId` no almacenado en el original                     | Añadir `let animId` y capturar el return de `requestAnimationFrame` para poder llamar `cancelAnimationFrame` en `destroy()`. |
| Script duplicado en HMR                                   | Guard `document.querySelector('script[src*="arkanoid"]')` en el `useEffect` de carga.                                        |
| Audio bloqueado en mobile                                 | El juego usa `Audio.cloneNode().play()`. No es bloqueable desde la plataforma; fuera de scope.                               |

---

## What is **not** in this spec

- Controles táctiles.
- Botones de selección de nivel en el HUD React (ya existen en el overlay canvas).
- Leaderboard por nivel.
- Sonidos configurables.
- Integración de otros juegos canvas.

Cada uno, si llega, va en su propio spec.
