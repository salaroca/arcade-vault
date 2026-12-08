# SPEC 13 — Rendimiento de GamePlayer: aislar re-renders de React (4 juegos)

**Estado:** Aprobado
**Depende de:** SPEC 12 (frogger-performance)
**Fecha:** 2026-12-08
**Objetivo (una frase):** Replicar el patrón de SPEC 12 en el `GamePlayer.tsx` compartido para que los cambios de puntuación/vidas/nivel no re-rendericen el árbol pesado (HUD, CRT, canvas, TouchControls, modal) en asteroides, tetris, arkanoid y serpentina de una sola refactorización.

---

## Contexto

Los 4 juegos vanilla (asteroides, tetris, arkanoid, serpentina) comparten un único componente:
`app/juego/[id]/jugar/GamePlayer.tsx`. Carga el `game.js` vía `<script>`, escucha eventos custom
del canvas (`av:scoreupdate`, `av:livesupdate`, `av:levelupdate`, `av:gameover`) y expone controles
por `window.AV_<ID>`. Frogger NO usa este componente (es React propio, optimizado en SPEC 12).

**Diagnóstico (citando líneas de `GamePlayer.tsx`), es el mismo anti-patrón que Frogger pre-SPEC 12:**

- `score/lives/level` viven en `useState` (`:43-45`).
- Los listeners de eventos custom hacen `setScore/setLives/setLevel` en cada evento (`:156-168`).
  Como asteroides y arkanoid emiten `av:scoreupdate` muy seguido (~60/s en ráfagas de un frame),
  cada evento provoca un commit de React que reconcilia TODO: HUD, `.crt`/`.crt-screen`, `<canvas>`,
  `<TouchControls>`, `.mobile-game-actions` y el modal.
- El HUD renderiza los valores como hijos de texto (`:234` puntuación, `:238` vidas, `:242` nivel),
  de modo que no basta mutar el DOM por `ref`: React los pisaría en el siguiente render del padre.
- El modal lee `score` de estado (`:410`) y `saveScore` lee `score` para localStorage y Supabase
  (`:198`, `:201`).
- El path demo de juegos NO implementados (`:78-87`) usa `setInterval` + `setScore` (`:80`) y un
  umbral que hace `setLevel` (`:86`): re-render en cada tick aunque el juego no esté activo.

El objetivo: un cambio de stat solo actualiza el indicador por DOM; 0 commits de React durante la
partida; canvas, CRT, TouchControls y modal intactos.

**Hallazgos de la auditoría previa (4 instancias), ya confirmados e incorporados:**

- **tetris — mapeo invertido, NO corregir.** Tetris no tiene vidas: emite `av:livesupdate` con
  `detail.lives = level` y NUNCA emite `av:levelupdate`. El slot "Vidas" del HUD muestra el nivel.
  Se mantiene el mapeo evento→callback 1:1 (`av:livesupdate → applyLives`) tal cual hoy. Su
  `updateHUD()` muta un `#score` inexistente en GamePlayer → inocuo, no se toca `game.js`.
- **asteroides y arkanoid — `av:levelupdate` nunca se emite.** `applyLevel` solo correrá en montaje
  y en restart. Es un bug de contrato preexistente en esos `game.js`; corregirlo queda FUERA
  (sería otro spec). Se documenta, no se toca.
- **Valores absolutos.** Todos los eventos traen el valor acumulado absoluto (no deltas), así que
  ráfagas multi-evento por frame son seguras con el patrón de refs: múltiples `applyScore` =
  mutaciones baratas de `textContent`, 0 commits.

## Alcance

**Dentro (`app/juego/[id]/jugar/GamePlayer.tsx` + `app/components/TouchControls.tsx`):**

- Sacar `score/lives/level` de `useState` → `useRef` + mutación directa de DOM del HUD.
- Callbacks `applyScore`/`applyLives`/`applyLevel` estables (`useCallback([])`).
- HUD con los `.v` de puntuación/vidas/nivel vacíos + `ref=`.
- `useEffect` de montaje que fija valores iniciales (`0` / `♥ ♥ ♥` / `01`).
- Listeners de eventos custom escriben vía `applyX` en vez de `setX`.
- Reescribir el path demo de no-implementados (`:78-87`) para usar `applyScore`/`applyLevel` + refs,
  manteniendo comportamiento visual idéntico (cadencia 220ms, salto de nivel cada ~2500).
- `restart()` resetea por `applyX(…)` + los `setX` puntuales que queden.
- Modal y `saveScore` leen `scoreValueRef.current`.
- `React.memo` en `TouchControls` (prop `gameId` string estable → bail-out).
- Auditoría de cleanup de listeners/scripts.

**Fuera (solo se documenta, NO se implementa):**

- Cualquier `game.js` (draw loops, `updateHUD`, emisión de eventos). En particular:
  - El contrato roto `av:levelupdate` de asteroides/arkanoid (otro spec).
  - El mapeo invertido de tetris (es intencional / correcto para su HUD).
  - El clamp de `dt` en `arkanoid/game.js`.
- La asimetría de cleanup de arkanoid: su efecto de carga (`:149-151`) NO hace `removeChild` de sus
  3 scripts (a diferencia de asteroides/tetris/serpentina que sí retiran los suyos). Se documenta
  como deuda; no se modifica el comportamiento de carga de scripts en este spec.
- Frogger (ya hecho en SPEC 12).
- Métricas numéricas de fps (optimización por inspección con el Profiler).

## Modelo de datos

No hay nuevas estructuras ni persistencia. Solo se reubica dónde vive el estado React existente:

- `score/lives/level` → refs (`scoreValueRef` número vivo + `scoreElRef`/`livesElRef`/`levelElRef`
  nodos DOM).
- Se mantienen en `useState`: `paused`, `over`, `name`, `saved`, `skin`, `isTouch`.

## Plan de implementación

1. Eliminar `useState` de `score/lives/level` (`:43-45`).
2. Añadir refs: nodos `scoreElRef`/`livesElRef`/`levelElRef` + valor vivo `scoreValueRef`.
3. Añadir `applyScore`/`applyLives`/`applyLevel` con `useCallback([])`, formato idéntico al HUD:
   score `toLocaleString("es-ES")` (+ `scoreValueRef.current = s`); lives `"♥ ".repeat(l).trim() || "—"`;
   level `String(lv).padStart(2,"0")`.
4. `useEffect` de montaje que llama `applyScore(0)/applyLives(3)/applyLevel(1)`.
5. HUD: `.v` de puntuación/vidas/nivel vacíos con `ref=`; el `.v` de Jugador conserva `{name}`.
6. Listeners custom: `onGameOver` → `applyScore(detail.score)` + `setOver(true)`;
   `onScoreUpdate → applyScore`; `onLivesUpdate → applyLives`; `onLevelUpdate → applyLevel`.
7. Path demo no-implementados: `setInterval` escribe `applyScore(scoreValueRef.current + delta)`;
   el umbral de nivel se evalúa con `scoreValueRef.current` y escribe `applyLevel(levelValueRef.current + 1)`.
   Sin `setState`, manteniendo cadencia y saltos.
8. `restart()`: `applyScore(0)/applyLives(3)/applyLevel(1)` + `setPaused(false)/setOver(false)/setSaved(false)`.
9. Modal (`:410`) y `saveScore` (`:198`,`:201`) leen `scoreValueRef.current`.
10. `TouchControls` → `export default memo(TouchControls)`.
11. Auditar cleanup de los 4 listeners, el `touchmove`, el `av:skinchange` y los scripts.

## Criterios de aceptación

- [ ] En Profiler, un cambio de puntuación/vidas/nivel durante la partida NO dispara ningún commit;
      el HUD se actualiza por DOM. Válido para los 4 juegos.
- [ ] `score/lives/level` ya no son `useState`; el `useState` restante se limita a
      `paused/over/name/saved/skin/isTouch`.
- [ ] Canvas, CRT, TouchControls y modal no se re-renderizan durante el juego.
- [ ] `TouchControls` envuelto en `React.memo`; bail-out con `gameId` estable.
- [ ] El path demo de no-implementados conserva cadencia y salto de nivel visual, sin re-render por tick.
- [ ] Contrato de eventos (`av:scoreupdate/livesupdate/levelupdate/gameover`) y `window.AV_<ID>` intactos.
- [ ] Jugabilidad, HUD, modal, guardado en Supabase + localStorage, pausa, skins y mobile sin regresión.
- [ ] Listeners y scripts se registran una vez y se limpian; sin acumulación tras varios reinicios.

## Decisiones tomadas y descartadas

- **`useRef` + DOM para stats vivos**, no subcomponentes memoizados. Patrón literal de SPEC 12.
- **Una sola refactorización para los 4 juegos**, por ser un componente compartido.
- **No tocar ningún `game.js`.** Los bugs de contrato (`av:levelupdate` ausente en asteroides/arkanoid)
  y el mapeo de tetris quedan fuera; se documentan.
- **`React.memo` en TouchControls**, no en `<canvas>` (nodo plano, no componente).
- **Sin criterio numérico de fps**; aceptación estructural.

## Riesgos identificados

- **HUD pisado por re-render del padre** si un `.v` mutado conserva hijo de texto. Mitigación: `.v`
  vacíos en el JSX (trampa clave de SPEC 12).
- **Path demo con stale closure** si usa `score` capturado. Mitigación: leer/escribir siempre vía
  refs (`scoreValueRef`/`levelValueRef`), no estado.
- **`av:levelupdate` ausente** en asteroides/arkanoid hace que el nivel no avance en partida; es
  preexistente, no introducido aquí.

## Implementación — hallazgos y soluciones aplicadas

Registro de lo encontrado y cambiado realmente.

### `app/juego/[id]/jugar/GamePlayer.tsx`

- Eliminados los `useState` de `score/lives/level`. `useState` restante: `paused/over/name/saved/skin/isTouch`.
- Añadidos refs de nodo `scoreElRef`/`livesElRef`/`levelElRef` + valores vivos `scoreValueRef`
  (modal + Supabase + demo) y `levelValueRef` (demo). `applyScore`/`applyLives`/`applyLevel` con
  `useCallback([])` mutan `textContent` con el formato exacto del HUD previo.
- `useEffect` de montaje fija `0 / ♥ ♥ ♥ / 01`. Clave para asteroides/arkanoid, que NUNCA emiten
  `av:levelupdate`: sin este efecto el slot Nivel quedaría vacío toda la partida.
- HUD: los `.v` de puntuación/vidas/nivel van vacíos con `ref=`; el `.v` de Jugador conserva `{name}`.
- Listeners custom pasan de `setX` a `applyX`. `onGameOver → applyScore + setOver(true)`. Mapeo
  tetris (`av:livesupdate → applyLives` = nivel) conservado 1:1; comentado en el código.
- Deps del efecto de listeners ampliadas a `[implemented, applyScore, applyLives, applyLevel]`; como
  los callbacks son estables (`useCallback([])`), NO re-registran los listeners.
- Path demo (`setInterval`): ahora lee/escribe `scoreValueRef`/`levelValueRef` vía `applyScore`/
  `applyLevel`. Misma cadencia (220ms) y mismo umbral (`% 2500 < 100`). 0 re-render por tick. Evita
  además el stale closure que tendría al capturar `score` de estado.
- `restart()` resetea por `applyScore(0)/applyLives(3)/applyLevel(1)` + los `setX` puntuales.
- Modal y `saveScore` leen `scoreValueRef.current`.

### `app/components/TouchControls.tsx`

- `export default function TouchControls` → función interna + `export default memo(TouchControls)`.
  `gameId` estable → bail-out cuando GamePlayer re-renderiza por `paused/skin/name`.

### Trampa confirmada (misma que SPEC 12)

- Los `.v` mutados por ref deben ir SIN hijo de texto en el JSX; de lo contrario React los pisaría
  en el siguiente re-render del padre (p.ej. al pausar o cambiar skin).

### Verificación

- `npx tsc --noEmit`: limpio.
- `npm run lint`: los únicos issues en archivos tocados son 2 preexistentes (`setIsTouch` en efecto,
  ternario de pausa) + 1 nuevo esperado: lectura de `scoreValueRef.current` en el JSX del modal.
  Es el patrón canónico de SPEC 12 (Frogger `page.tsx:243`): el modal solo monta tras `setOver(true)`
  ya commiteado, así que el valor del ref es estable. Resto de errores de lint viven en
  `references/templates/` (plantillas ajenas, no tocadas).

### Deuda documentada (fuera de alcance, NO tocada)

- `av:levelupdate` nunca emitido por asteroides/arkanoid (bug de contrato en sus `game.js`).
- Mapeo invertido de tetris (intencional para su HUD sin vidas).
- Efecto de carga de arkanoid (`game.js` vía 3 scripts) NO hace `removeChild` en cleanup, a
  diferencia de asteroides/tetris/serpentina. Asimetría preexistente.
- Clamp de `dt` en `arkanoid/game.js`.
