# SPEC 05 — Integración del juego Asteroides en canvas

> **Status:** Implementado
> **Depends on:** SPEC 01
> **Date:** 2026-11-28
> **Objective:** Integrar el juego Asteroides (canvas HTML5 vanilla) en la plataforma Next.js, reemplazando el placeholder animado de `GamePlayer` con el canvas real, y conectar game-over y pausa al shell de React.

---

## Scope

**In:**

- Cambiar `id: "rocas"` → `id: "asteroides"` en `app/data/games.ts`, actualizando título y descripción si no coinciden con el juego real.
- Copiar `references/started-games/02-asteroids/game.js` a `public/games/asteroides/game.js` con modificaciones mínimas (ver plan).
- Copiar `references/started-games/02-asteroids/favicon.svg` a `public/games/asteroides/favicon.svg`.
- Modificar `app/juego/[id]/jugar/GamePlayer.tsx` para que, cuando `id === "asteroides"`, cargue el canvas real en lugar del placeholder.
- Conectar el botón PAUSA del HUD React al loop del canvas.
- Conectar el game-over del canvas al modal React existente (con guardado en localStorage).

**Out of scope:**

- Sincronización en tiempo real del score/vidas/nivel del canvas con el HUD React — spec futuro.
- Guardado de puntuaciones en Supabase — spec futuro.
- Controles táctiles / mobile — spec futuro.
- Integración de otros juegos canvas (serpentina, invasores, etc.) — cada uno en su propio spec.
- Cambios en rutas, layout o navegación.
- Cambios en el `GamePlayer` para IDs distintos de `"asteroides"`.

---

## Data model

No se introducen nuevas estructuras. El guardado de puntuaciones usa el mismo formato `av_scores` en localStorage que el `GamePlayer` actual:

```ts
{
  game: string;
  score: number;
  name: string;
  at: number;
}
```

---

## Implementation plan

1. **Actualizar `games.ts`** — Cambiar la entrada con `id: "rocas"` a `id: "asteroides"`. Ajustar `title`, `short` y `long` para que describan el juego real (nave triangular, asteroides que se parten, espacio toroidal). Verificar: `GAMES.find(g => g.id === "asteroides")` devuelve la entrada correcta.

2. **Copiar assets a `public/`** — Crear el directorio `public/games/asteroides/` y copiar:
   - `references/started-games/02-asteroids/game.js` → `public/games/asteroides/game.js`
   - `references/started-games/02-asteroids/favicon.svg` → `public/games/asteroides/favicon.svg`

   Verificar: `GET /games/asteroides/game.js` devuelve 200 en dev.

3. **Modificar `public/games/asteroides/game.js`** — Tres cambios en el archivo copiado:

   a. **Canvas id:** Cambiar `document.getElementById('canvas')` → `document.getElementById('av-game-canvas')`.

   b. **Reemplazar el loop y el arranque final** — Las últimas líneas del archivo original son:

   ```js
   // original (lines ~499–510)
   let lastTime = null;
   function loop(ts) {
     const dt = lastTime === null ? 0 : Math.min((ts - lastTime) / 1000, 0.05);
     lastTime = ts;
     update(dt);
     draw();
     requestAnimationFrame(loop);
   }
   initGame();
   requestAnimationFrame(loop);
   ```

   Reemplazarlas por:

   ```js
   let lastTime = null;
   let animId;
   let _paused = false;
   let _gameOverFired = false;

   function loop(ts) {
     const dt = lastTime === null ? 0 : Math.min((ts - lastTime) / 1000, 0.05);
     lastTime = ts; // siempre se actualiza; evita salto de dt al reanudar
     if (!_paused) {
       update(dt);
       draw();
     }
     animId = requestAnimationFrame(loop);
   }

   window.AV_ASTEROIDES = {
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
       cancelAnimationFrame(animId);
     },
   };

   initGame();
   animId = requestAnimationFrame(loop);
   ```

   c. **Evento game-over:** En `killShip()`, justo después de `state = 'gameover'`:

   ```js
   if (!_gameOverFired) {
     _gameOverFired = true;
     window.dispatchEvent(new CustomEvent("av:gameover", { detail: { score } }));
   }
   ```

   Eliminar también `if (pressed('Space')) initGame();` del bloque `update` para estado `'gameover'` (el reinicio lo gestiona el modal React).

   Verificar: `tsc --noEmit` no produce errores; el archivo sigue siendo JS válido.

4. **Modificar `GamePlayer.tsx`** — Añadir una rama condicional cuando `id === "asteroides"`:

   - **Canvas:** Renderizar `<canvas id="av-game-canvas" width={800} height={600} style={{ maxWidth: '100%', display: 'block' }} />` dentro del `div.crt-screen`, en lugar del `div.game-arena` existente.

   - **Carga del script:** En un `useEffect` que corra solo al montar (deps `[]`):

     ```ts
     const script = document.createElement("script");
     script.src = "/games/asteroides/game.js";
     document.body.appendChild(script);
     return () => {
       window.AV_ASTEROIDES?.destroy();
       document.body.removeChild(script);
     };
     ```

   - **Escuchar game-over:** En el mismo o en otro `useEffect`:

     ```ts
     const handler = (e: Event) => {
       const ev = e as CustomEvent<{ score: number }>;
       setScore(ev.detail.score);
       setOver(true);
     };
     window.addEventListener("av:gameover", handler);
     return () => window.removeEventListener("av:gameover", handler);
     ```

   - **Botón PAUSA:** Llamar a `window.AV_ASTEROIDES?.pause()` al pausar y `window.AV_ASTEROIDES?.resume()` al reanudar, además de `setPaused`.

   - **Botón JUGAR DE NUEVO (modal):** Llamar a `window.AV_ASTEROIDES?.restart()` además de `restart()`.

   - **HUD React:** No se modifica. El HUD de React (Jugador, Puntuación, Vidas, Nivel, botones) permanece visible tal como está. El juego además dibuja su propio HUD dentro del canvas. Ambos coexisten; la sincronización del score/vidas/nivel entre canvas y HUD React queda para un spec futuro.

   Verificar: `tsc --noEmit` no produce errores.

5. **Smoke test en el navegador** — Arrancar `next dev`, navegar a `/juego/asteroides/jugar`:
   - La nave aparece y responde a `← → ↑ Espacio`.
   - Los asteroides se parten al disparar.
   - PAUSA detiene el movimiento; REANUDAR lo restaura.
   - Al perder las 3 vidas, aparece el modal React con la puntuación real.
   - "GUARDAR PUNTUACIÓN" escribe en `localStorage.av_scores`.
   - "JUGAR DE NUEVO" reinicia el canvas sin recargar la página.
   - Ninguna otra página ni juego presenta regresiones.

---

## Acceptance criteria

- [ ] `GAMES.find(g => g.id === "asteroides")` existe en `games.ts`; ya no existe ninguna entrada con `id: "rocas"`.
- [ ] `public/games/asteroides/game.js` existe y es accesible en `GET /games/asteroides/game.js`.
- [ ] `window.AV_ASTEROIDES.pause/resume/restart/destroy` están definidos cuando el juego está cargado.
- [ ] El juego renderiza la nave y los asteroides en el canvas dentro del frame CRT.
- [ ] El botón PAUSA congela el loop del canvas; REANUDAR lo restaura.
- [ ] Al agotarse las 3 vidas, el modal React aparece con la puntuación tomada del evento `av:gameover`.
- [ ] "GUARDAR PUNTUACIÓN" persiste `{game:"asteroides", score, name, at}` en `localStorage.av_scores`.
- [ ] "JUGAR DE NUEVO" llama a `restart()` y limpia el modal sin recargar la página.
- [ ] `tsc --noEmit` no produce errores.
- [ ] El resto de juegos (`bloque-buster`, `caida`, etc.) no presentan regresiones.

---

## Decisions

- **Sí: `public/` + `<script>` dinámico en lugar de import ES.** `game.js` usa globals y no tiene exports; convertirlo a módulo ESM requeriría refactorizar todo el archivo. Cargar como script externo lo mantiene intacto.
- **No: módulo ESM / React component.** Coste desproporcionado para el objetivo; se deja como opción para un refactor futuro.
- **Sí: ambos HUDs coexisten.** El juego dibuja su HUD en canvas (score/lives/level) y el HUD de React permanece intacto. La sincronización entre ambos queda para un spec futuro.
- **Sí: `CustomEvent` para game-over.** Desacopla el juego del framework; el juego no necesita saber que existe React.
- **Sí: id `"asteroides"` (no `"rocas"`).** El juego de referencia se llama Asteroids; `"rocas"` era un placeholder genérico.
- **Sí: localStorage para puntuaciones.** Mantiene coherencia con el resto del `GamePlayer`; migración a Supabase queda para un spec futuro.
- **Sí: solo `"asteroides"` en este spec.** Patrón reutilizable, pero cada juego canvas tiene su propio spec para evitar acoplamientos prematuros.

---

## Identified risks

- **Canvas id colisión:** Si otro script en la página usa `getElementById('av-game-canvas')`, el juego no inicializa. Mitigación: el id `av-game-canvas` es suficientemente específico.
- **Script duplicado en HMR:** En desarrollo con Turbopack, el `useEffect` puede ejecutarse dos veces (Strict Mode). Mitigación: en el `useEffect` de carga, verificar si el script ya existe antes de añadirlo (`document.querySelector('script[src*="asteroides"]')`).
- **Canvas 800×600 en pantallas pequeñas:** `max-width: 100%` escala el elemento visual pero no el canvas interno, produciendo blurriness. Mitigación: documentado como deuda de UX; fuera de scope de este spec.
