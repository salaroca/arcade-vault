# SPEC 07 — Integración del juego Tetris en canvas con leaderboard

> **Status:** Implementado
> **Depends on:** SPEC 05, SPEC 06
> **Date:** 2026-12-02
> **Objective:** Integrar el juego Tetris (canvas HTML5 vanilla) en la plataforma Next.js, siguiendo el patrón de SPEC 05 para la integración canvas y SPEC 06 para el leaderboard.

---

## Scope

**In:**

- Añadir entrada `id: "tetris"` en `app/data/games.ts`.
- Copiar `references/started-games/03-tetris/game.js` a `public/games/tetris/game.js` con modificaciones mínimas de integración.
- Modificar `app/juego/[id]/jugar/GamePlayer.tsx` para que, cuando `id === "tetris"`, cargue el canvas real.
- Conectar PAUSA, game-over y restart del canvas al shell de React via `window.AV_TETRIS` y eventos custom.
- Leaderboard filtrado por `"tetris"` en `/juego/tetris` (columna derecha, igual que Asteroides).

**Out of scope:**

- Preview de siguiente pieza (`next-canvas`) — se omite; `drawNext()` quedará defensivo.
- HUD DOM interno del juego original (`scoreEl`, `linesEl`, `levelEl`, overlay) — se hace defensivo (no crash) y el HUD de React recibe los valores via eventos.
- Controles táctiles / mobile.
- Tema claro/oscuro del juego original.
- Integración de otros juegos canvas.

---

## Data model

No se introducen nuevas estructuras. Reutiliza la tabla `scores` y `lib/supabase/scores.ts` creados en SPEC 06.

---

## Implementation plan

### Paso 1 — Entrada en `games.ts`

Añadir al array `GAMES`:

```ts
{
  id: "tetris",
  title: "TETRIS",
  short: "Encaja piezas antes de que el techo te aplaste.",
  long: "Piezas tetrominó descienden desde el vacío digital. Rota, desliza y encástralas para limpiar líneas antes de que colmen la grilla. La velocidad escala sin piedad cada 10 líneas borradas.",
  cat: "PUZZLE",
  cover: "cover-tetris",
  color: "cyan",
  best: 0,
  plays: "0",
}
```

Verificar: `grep '"tetris"' app/data/games.ts` devuelve la entrada.

### Paso 2 — Assets públicos

```bash
mkdir -p public/games/tetris
cp references/started-games/03-tetris/game.js public/games/tetris/game.js
```

Verificar: `public/games/tetris/game.js` existe.

### Paso 3 — Adaptar `public/games/tetris/game.js`

El game.js original depende de elementos DOM que no existen en el layout de Next.js. Modificaciones mínimas:

**a) Canvas id** — Cambiar:

```js
const canvas = document.getElementById("board");
```

→

```js
const canvas = document.getElementById("av-tetris-canvas");
```

**b) Defensive null-checks para elementos HUD** — Los elementos `nextCanvas`, `scoreEl`, `linesEl`, `levelEl`, `overlay`, `overlayTitle`, `overlayScore`, `restartBtn` pueden ser null. Cambiar todas las asignaciones a `.textContent` y `.classList` para usar optional chaining (`?.`). Añadir guard en `restartBtn?.addEventListener`. Añadir `if (!nextCanvas) return;` al inicio de `drawNext()`.

**c) Reemplazar `endGame()`** — Añadir flag `_gameOverFired` y dispatch del evento:

```js
let _gameOverFired = false;

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle && (overlayTitle.textContent = "GAME OVER");
  overlayScore && (overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`);
  overlay?.classList.remove("hidden");
  if (!_gameOverFired) {
    _gameOverFired = true;
    window.dispatchEvent(new CustomEvent("av:gameover", { detail: { score } }));
  }
}
```

**d) Eventos de HUD en tiempo real** — En `updateHUD()`, añadir al final:

```js
window.dispatchEvent(new CustomEvent("av:scoreupdate", { detail: { score } }));
window.dispatchEvent(new CustomEvent("av:livesupdate", { detail: { lives: level } }));
```

(Se usa `level` en el slot `lives` del HUD de React para mostrar el nivel actual.)

**e) API de ventana + eliminar código no aplicable** — Eliminar el bloque `themeToggle` completo y la línea `restartBtn.addEventListener('click', init)`. Reemplazar la llamada final `init()` con:

```js
window.AV_TETRIS = {
  pause() {
    if (!gameOver && !paused) togglePause();
  },
  resume() {
    if (!gameOver && paused) togglePause();
  },
  restart() {
    _gameOverFired = false;
    init();
  },
  destroy() {
    cancelAnimationFrame(animId);
  },
};

init();
```

Verificar: el archivo sigue siendo JS válido (sin errores de sintaxis).

### Paso 4 — Declaración de tipo global en `GamePlayer.tsx`

Añadir al bloque `declare global`:

```ts
AV_TETRIS?: {
  pause(): void;
  resume(): void;
  restart(): void;
  destroy(): void;
};
```

### Paso 5 — Rama condicional en `GamePlayer.tsx`

Siguiendo exactamente el patrón de `isAsteroides`:

- **5a** `const isTetris = id === "tetris";`
- **5b** `useEffect` de carga del script (con guard `script[src*="tetris"]`).
- **5c** `useEffect` de eventos (`av:gameover`, `av:scoreupdate`, `av:livesupdate`).
- **5d** Rama en `togglePause`: `if (isTetris) { next ? window.AV_TETRIS?.pause() : window.AV_TETRIS?.resume(); }`.
- **5e** Rama en `handleRestart`: `if (isTetris) window.AV_TETRIS?.restart();`.
- **5f** Canvas en JSX — Tetris usa 300×600 (10 cols × 30 px, 20 filas × 30 px):

```tsx
{isAsteroides || isTetris ? (
  <canvas
    id={isTetris ? "av-tetris-canvas" : "av-game-canvas"}
    width={isTetris ? 300 : 800}
    height={600}
    style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }}
  />
) : (
  /* placeholder existente */
)}
```

- **5g** Añadir `isTetris` a las dos condiciones que frenan el ticker de score y el cálculo de nivel.

### Paso 6 — Tabla `scores` en Supabase

Ya existe (creada en SPEC 06). Saltar este paso.

### Paso 7 — Smoke test

1. Arrancar `next dev`.
2. Navegar a `/juego/tetris/jugar`.
3. Verificar que el canvas aparece (grilla 10×20) y las piezas descienden.
4. PAUSA congela el loop; REANUDAR lo restaura.
5. Al llenar la grilla, el modal aparece con la puntuación real del canvas.
6. "GUARDAR PUNTUACIÓN" escribe en localStorage y Supabase.
7. "JUGAR DE NUEVO" reinicia sin recargar la página.
8. El leaderboard lateral muestra puntuaciones filtradas por `"tetris"`.

---

## Acceptance criteria

- [ ] `GAMES.find(g => g.id === "tetris")` existe en `games.ts`.
- [ ] `public/games/tetris/game.js` es accesible en `GET /games/tetris/game.js`.
- [ ] `window.AV_TETRIS.pause/resume/restart/destroy` están definidos cuando el juego está cargado.
- [ ] El juego renderiza la grilla y los tetrominós en el canvas dentro del frame CRT.
- [ ] PAUSA congela el loop; REANUDAR lo restaura.
- [ ] Al colmar la grilla, el modal React aparece con la puntuación del evento `av:gameover`.
- [ ] "GUARDAR PUNTUACIÓN" persiste en `localStorage.av_scores` y en Supabase `scores`.
- [ ] "JUGAR DE NUEVO" llama a `restart()` sin recargar la página.
- [ ] El leaderboard lateral muestra las puntuaciones filtradas por `"tetris"`.
- [ ] El resto de juegos (`asteroides`, etc.) no presentan regresiones.
- [ ] `tsc --noEmit` no produce errores.

---

## Decisions

- **Sí: `public/` + `<script>` dinámico en lugar de import ESM.** `game.js` usa globals y no tiene exports; convertirlo a ESM requeriría refactorizar todo el archivo. Mismo motivo que SPEC 05.
- **Sí: reutilizar la tabla `scores` existente.** Ya creada en SPEC 06 con campo `game` para filtrar. No se crea tabla nueva.
- **Sí: leaderboard en la página del juego.** Patrón establecido en SPEC 06; `<Leaderboard game="tetris" />` como columna derecha.
- **No: preview de siguiente pieza.** El `next-canvas` del juego original no existe en el layout de Next.js. `drawNext()` queda defensivo (retorna si `nextCanvas` es null). Deuda de UX para un spec futuro.
- **Sí: HUD DOM defensivo + eventos.** `scoreEl`, `linesEl`, `levelEl`, `overlay` del original no existen; se usa optional chaining para evitar crashes. El HUD de React recibe valores via `av:scoreupdate` y `av:livesupdate`.
- **Sí: `level` como valor de `av:livesupdate`.** El slot de "Vidas" del HUD de React se reutiliza para mostrar el nivel del Tetris. Pragmático, sin modificar la estructura del HUD.

---

## Identified risks

- **`nextCanvas` null en `drawNext()`:** Sin guard crashea al llamar `nextCtx.clearRect(...)`. Mitigación: `if (!nextCanvas) return;` al inicio de `drawNext()`.
- **`togglePause()` interna vs. API externa:** La función `togglePause()` del juego gestiona el RAF directamente. `AV_TETRIS.pause/resume` la invoca con guards de estado para evitar doble-toggle.
- **Canvas 300×600 en pantallas pequeñas:** `width: "100%"` escala el elemento visual pero no el canvas interno. Misma deuda de UX que SPEC 05.
- **Script duplicado en HMR:** Mitigación: guard `document.querySelector('script[src*="tetris"]')` en el `useEffect` de carga.
