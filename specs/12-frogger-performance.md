# SPEC 12 — Rendimiento de Frogger: aislar re-renders de React

**Estado:** Aprobado
**Depende de:** SPEC 11 (mobile-gamepad-neon), SPEC 10 (mobile-touch-controls)
**Fecha:** 2026-12-08
**Objetivo (una frase):** Eliminar los re-renders innecesarios de React en la página de juego de Frogger para que los cambios de puntuación/vidas/nivel no re-rendericen todo el árbol pesado (CRT, TouchControls, canvas, modal).

---

## Contexto

El usuario reporta problemas de rendimiento en Frogger. Frogger es el único juego que NO
sigue el patrón común (JS vanilla en `public/games/` + `GamePlayer.tsx`): es un componente
React (`components/games/FroggerGame.tsx`) renderizado desde `app/games/frogger/play/page.tsx`.

**Diagnóstico tras leer el código:**

- El game loop (rAF + delta-time, `FroggerGame.tsx:637-646`) y el `draw()` del canvas están
  bien: un único rAF, cancelado en cleanup, ~28 entidades/frame → coste de canvas despreciable
  a 60 fps en desktop.
- Los callbacks (`onScoreChange/onLivesChange/onLevelChange`) **están guardados**
  (`FroggerGame.tsx:263,279,395-401`): solo disparan cuando el valor cambia, no por frame.
- **El coste real:** `score/lives/level` viven como `useState` en `FroggerPlayPage`
  (`page.tsx`). Cada cambio re-renderiza TODA la página: HUD, bloque `.crt` + `.crt-screen`,
  `<FroggerGame>`, `<TouchControls>`, `.mobile-game-actions` y el modal. Un avance de rana
  dispara una reconciliación completa del árbol, no solo del indicador que cambió.
- `FroggerGame` no está memoizado (`React.memo`), así que re-ejecuta su función en cada
  re-render del padre (barato, pero evitable), y su efecto `cb.current = {...}` sin deps
  (`:155-156`) corre tras cada render.
- Riesgo secundario: listener `av:skinchange` añadido en el efecto principal (`:198`) — revisar
  que no se acumule.

El objetivo es que un cambio de stat solo actualice el indicador correspondiente, dejando
intactos canvas, CRT, TouchControls y modal.

## Alcance

**Dentro:**

- `components/games/FroggerGame.tsx` y `app/games/frogger/play/page.tsx`.
- Aislar el estado `score/lives/level` para que su actualización no re-renderice el subárbol
  del canvas ni los controles.
- Memoizar `FroggerGame` y estabilizar los props/callbacks que recibe.
- Revisar y confirmar limpieza correcta de listeners (`keydown`, `av:skinchange`) y del rAF.

**Fuera (NO en este spec):**

- Los otros 4 juegos (asteroides, tetris, arkanoid, serpentina). El usuario acotó a **solo Frogger**.
- Migrar Frogger al patrón `public/games/` + `GamePlayer.tsx`. Se mantiene como componente React.
- Optimizaciones del `draw()` del canvas (precaching de fondo estático, etc.): fuera salvo que
  el profiling demuestre que es hotspot.
- Métricas numéricas de fps. El usuario eligió optimizar **por inspección**, sin criterio numérico.

## Modelo de datos

No introduce nuevas estructuras de datos ni persistencia. Solo reorganiza dónde vive el estado
React existente (`score/lives/level/paused/over/skin`).

## Plan de implementación

1. **Perfilar y confirmar el hotspot.** Con React DevTools Profiler (highlight updates), jugar
   una partida y confirmar que cada cambio de puntuación re-renderiza el bloque `.crt`,
   `<FroggerGame>` y `<TouchControls>`. Dejar constancia del antes. Sistema sigue funcional.

2. **Sacar `score/lives/level` del estado React y actualizar el HUD por `useRef` + DOM.**
   Principio: minimizar `useState`; lo que cambia durante la partida NO debe vivir en estado
   React porque cualquier `setState` re-renderiza el árbol. En su lugar:
   - Los callbacks del juego (`onScoreChange/onLivesChange/onLevelChange`) escriben directamente
     en el DOM del HUD vía `ref` (p.ej. `scoreRef.current.textContent = ...`), sin `setState`.
     Así un avance de rana **no dispara ningún render** de React.
   - Mantener en `useState` solo lo que cambia de forma puntual y sí debe reconciliar el árbol:
     `paused`, `over`, `skin`, `gameKey`, `name/saved` (modal). El `score` final para el modal
     de game-over se lee del `ref` (o se pasa en `onGameOver(finalScore)`), no de estado vivo.
   - Si alguna vía por `ref` resulta inviable para un indicador concreto, el fallback es aislarlo
     en un subcomponente `React.memo` suscrito solo a ese valor — pero la opción por defecto es
     `ref` + DOM, sin render.

3. **Memoizar `FroggerGame` y estabilizar sus props.** Envolver `FroggerGame` en `React.memo`.
   Garantizar que los callbacks que recibe son estables (los `setX` de `useState` ya lo son;
   estabilizar `onGameOver`/handlers con `useCallback`). Así el remonte solo ocurre al cambiar
   `key={gameKey}` (reinicio real de partida).

4. **Auditar listeners y cleanup.** Confirmar que `keydown` y `av:skinchange`
   (`FroggerGame.tsx:198,632,647-649`) se registran una sola vez y se limpian; que el rAF se
   cancela; y que el efecto `cb.current` sin deps (`:155-156`) no causa trabajo observable.
   Corregir cualquier acumulación detectada.

5. **Re-perfilar y comparar.** Repetir el Profiler: un cambio de stat solo debe marcar el
   indicador afectado; canvas, CRT, TouchControls y modal no deben re-renderizar durante el juego.

## Criterios de aceptación

- [ ] En React DevTools Profiler, un cambio de puntuación/vidas/nivel durante la partida NO
      dispara **ningún** render de React (0 commits); el HUD se actualiza vía `ref`/DOM.
- [ ] `score/lives/level` ya no son `useState`; el `useState` restante en `FroggerPlayPage` se
      limita a estado puntual (`paused/over/skin/gameKey/name/saved`).
- [ ] El canvas de Frogger solo se remonta al reiniciar partida (cambio de `gameKey`), no al
      cambiar score/vidas/nivel.
- [ ] `FroggerGame` está envuelto en `React.memo` y sus callbacks son referencialmente estables
      entre renders del padre.
- [ ] El loop sigue cancelando el rAF y retirando los listeners (`keydown`, `av:skinchange`) en
      cleanup; no se acumulan listeners tras varias partidas (`JUGAR DE NUEVO` repetido).
- [ ] La jugabilidad, puntuación, vidas, niveles, skins, pausa, game-over y guardado de score en
      Supabase siguen funcionando igual que antes.

## Decisiones tomadas y descartadas

- **Solo Frogger (no los 5 juegos).** Elección del usuario. Los otros 4 usan el patrón
  `GamePlayer.tsx` con eventos custom y quedan fuera.
- **No migrar Frogger al patrón `public/games/`.** Se mantiene como componente React; el problema
  es de re-renders, no de arquitectura de carga.
- **Foco en re-renders, no en el canvas.** El `draw()` y el rAF ya están bien; la hipótesis
  (confirmada por lectura de código) es que el coste está en la reconciliación del árbol React
  en cada cambio de stat.
- **`useRef` + DOM en vez de `useState` para stats vivos.** Minimizar `useState`: todo lo que
  cambia durante la partida (`score/lives/level`) se actualiza por `ref` directo al DOM para
  evitar el render por completo, en lugar de aislarlo en subcomponentes memoizados (fallback).
- **Sin criterio numérico de fps.** Optimización por inspección con el Profiler, según pidió el
  usuario. Los criterios de aceptación son estructurales (qué se re-renderiza), no de framerate.

## Riesgos identificados

- **Stale closures al estabilizar callbacks.** Mover lógica a `useCallback`/memo puede capturar
  valores obsoletos. Mitigación: el patrón `cb.current` existente ya desacopla; mantenerlo.
- **El profiling podría revelar que el coste no está en React.** Si el paso 1 no confirma la
  hipótesis, reorientar (p.ej. coste del canvas) antes de refactorizar a ciegas.

## Implementación — hallazgos y soluciones aplicadas

Registro de lo encontrado y lo que se cambió realmente, para referencia futura.

### Paso 2 — `score/lives/level` fuera de `useState` (`app/games/frogger/play/page.tsx`)

**Hallazgo:** `score/lives/level` eran `useState` en `FroggerPlayPage`. Cada cambio (muy
frecuente: un avance de rana suma puntos) re-renderizaba toda la página, incluido el subárbol
pesado (`.crt`, `<FroggerGame>`, `<TouchControls>`, `.mobile-game-actions`, modal).

**Trampa detectada al implementar:** no basta con mutar el DOM por `ref` si el nodo tiene un hijo
de texto declarado en el JSX (`<div className="v">{score}</div>`). React reconcilia ese texto en
cada re-render del padre y **pisaría** la mutación imperativa.

**Solución aplicada:**

- Eliminados los `useState` de `score/lives/level`. El `useState` restante queda limitado a estado
  puntual: `paused`, `over`, `skin`, `name`, `saved`, `gameKey`, `isTouch`.
- Los `.v` del HUD (puntuación/vidas/nivel) se renderizan **vacíos** en el JSX
  (`<div className="v" ref={scoreElRef} />`) para que React no reconcilie su texto.
- Refs: `scoreElRef`/`livesElRef`/`levelElRef` (nodos DOM) + `scoreValueRef` (número vivo para el
  modal de game-over y el guardado en Supabase).
- Callbacks `applyScore`/`applyLives`/`applyLevel` con `useCallback` (deps vacías → estables)
  escriben `textContent` directo. Resultado: un cambio de stat **no dispara ningún render**.
- `useEffect` de montaje fija los valores iniciales (`0` / `♥ ♥ ♥` / `01`) porque `onLivesChange`
  no se emite al montar; `playAgain` los resetea por los mismos callbacks.
- `handleGameOver` pasa a `useCallback`, guarda el score final en `scoreValueRef` y abre el modal;
  el modal lee `scoreValueRef.current`; `saveScore` usa `scoreValueRef.current` para Supabase.

### Paso 3 — `memo` en `FroggerGame` (`components/games/FroggerGame.tsx`)

**Hallazgo:** `FroggerGame` no estaba memoizado; se re-ejecutaba en cada re-render del padre
aunque sus props no cambiaran.

**Solución aplicada:**

- `export default function FroggerGame` → función interna + `export default memo(FroggerGame)`
  (import `memo` de `react`).
- Con los callbacks ya estables (Paso 2), `memo` hace bail-out cuando el padre re-renderiza por
  estado no relacionado (`name`/`saved`). Solo re-renderiza si cambian `paused`/`skin`, y solo se
  remonta al cambiar `key={gameKey}`.
- Compatible con el `dynamic(() => import(...))` de la página: `memo()` envuelve el default export
  que el import resuelve.

### Pendiente

- **Paso 4** (auditar listeners `keydown`/`av:skinchange`, cancelación del rAF y el efecto
  `cb.current` sin deps) y **Paso 5** (re-perfilar) aún no implementados.
