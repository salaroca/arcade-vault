---
name: add-game
description: Integra un nuevo juego canvas en Arcade Vault — crea la spec, añade la entrada en games.ts, copia y adapta el JS de referencia, registra los eventos en GamePlayer.tsx y conecta el leaderboard de Supabase. Usar cuando se quiera agregar un juego nuevo a la plataforma.
argument-hint: "id del juego (kebab-case) o descripción corta"
---

# /add-game — Integrador de juegos canvas

## Contexto de sesión

Juegos ya registrados en la plataforma:
!`grep 'id:' app/data/games.ts 2>/dev/null | sed 's/.*id: "\(.*\)".*/\1/'`

Juegos disponibles en referencias:
!`ls references/started-games/ 2>/dev/null || echo "Sin carpeta references/started-games/"`

Tabla scores en Supabase (vacío = aún no existe):
!`grep -r 'scores' lib/supabase/ 2>/dev/null | head -3`

---

Este skill crea primero la especificación del juego y luego la implementa paso a paso, siguiendo los patrones establecidos en SPEC 05 y SPEC 06.

---

## Fase 0 — Crear la especificación

**Antes de tocar ningún archivo de código**, leer:

1. `.claude/skills/spec/SKILL.md` — para entender el flujo y las reglas del spec-driven method.
2. `.claude/skills/spec/template.md` — para respetar exactamente la estructura de secciones, el formato del header, el estilo de los criterios de aceptación y las decisiones.
3. Los dos specs más recientes en `specs/` — para coincidir con el idioma, el estado (`Implementado`/`Draft`/etc.) y los convenios del proyecto.

Con esa referencia, escribir el archivo de spec **antes de implementar nada**:

- Determinar el número secuencial leyendo `ls specs/` y sumando uno al mayor existente (zero-padded a dos dígitos).
- El slug es `NN-<id>-canvas-leaderboard.md` (p.ej. `07-tetris-canvas-leaderboard.md`).
- Rellenar todas las secciones del template: header, scope, data model, implementation plan, acceptance criteria, decisions, risks.
  - **Status:** `Draft` (el usuario lo cambia a `Aprobado`/`Implementado` tras revisar).
  - **Depends on:** indicar los specs de los que depende (mínimo SPEC 05 y SPEC 06 como referencia de patrón).
  - En el **implementation plan** usar los mismos 7 pasos de la Fase 3 de este skill como base.
  - En **decisions** documentar al menos: por qué se usa `<script>` dinámico en lugar de import ESM, si se reutiliza o no la tabla `scores` existente, si el leaderboard se muestra en la página del juego.
- Guardar el archivo en `specs/NN-<slug>.md`.
- Anunciar la ruta al usuario y recordarle que está en `Draft` — puede pedir cambios antes de continuar con la implementación.

**No avanzar a la Fase 1 hasta que el archivo de spec esté escrito.**

---

## Fase 1 — Recoger información

Antes de hacer nada, necesitas saber:

1. Leer `app/data/games.ts` para ver los juegos existentes y el formato exacto de cada entrada.
2. Leer `app/juego/[id]/jugar/GamePlayer.tsx` para entender la estructura actual y el patrón del juego `asteroides`.
3. Leer `lib/supabase/scores.ts` y `lib/supabase/scores-server.ts` para confirmar que la capa de datos existe.
4. Ver `app/components/Leaderboard.tsx` para confirmar que el componente está disponible.

Si `$ARGUMENTS` está vacío, pregunta al usuario:

- ¿Cuál es el `id` del nuevo juego (kebab-case, p.ej. `serpentina`)?
- ¿Viene de `references/started-games/`? Si sí, ¿cuál carpeta?
- ¿Cuál es el nombre visible (título en mayúsculas), categoría (`ARCADE|PUZZLE|SHOOTER|VERSUS`) y color (`cyan|magenta|green|yellow`)?

Si `$ARGUMENTS` tiene contenido, úsalo como punto de partida y solo pregunta lo que falta.

---

## Fase 2 — Clarificar con preguntas (máximo 1 bloque de preguntas)

Usa `AskUserQuestion` con estas preguntas si aún no tienes las respuestas:

1. **Origen del JS**: ¿El juego viene de `references/started-games/<carpeta>/game.js` o hay que crearlo desde cero / traerlo de otro lado?
2. **API de ventana**: ¿El juego original ya expone `window.AV_<ID>` con `pause/resume/restart/destroy`? Si no, habrá que añadirlo.
3. **Eventos**: ¿El game.js ya emite `av:gameover` con `{ score }`? ¿Emite `av:scoreupdate` y `av:livesupdate`? Lista solo los que existen o que el usuario quiere añadir.
4. **Canvas id**: ¿Cuál debe ser el `id` del elemento `<canvas>`? Recomendación: `av-<game-id>-canvas` (p.ej. `av-tetris-canvas`).
5. **Leaderboard**: ¿Mostrar el leaderboard filtrado por este juego en su página `/juego/[id]`? (Sí por defecto.)

Con estas respuestas puedes ejecutar todos los pasos sin más preguntas.

---

## Fase 3 — Implementación

**Antes de ejecutar ningún paso**, leer `.claude/skills/spec-impl/SKILL.md` para adoptar su ritmo de trabajo:

- Crear la rama git `spec-NN-<id>-canvas-leaderboard` (respetando el flag `AutoCreateBranch` de `specs/.spec-config.yml`).
- Implementar un paso, mostrar el diff y pausar antes de continuar al siguiente.
- Gestionar commits por paso según el flag `AutoCommitSteps`.
- Si surge una ambigüedad no resuelta en la spec, parar y preguntar — no improvisar.

Ejecuta los pasos en orden. Marca cada uno como completado antes de pasar al siguiente.

### Paso 1 — Entrada en `games.ts`

Añadir una nueva entrada al array `GAMES` en `app/data/games.ts` con los campos:

- `id`: el id kebab-case
- `title`: nombre en mayúsculas
- `short`: descripción corta (1 línea)
- `long`: descripción larga (2-3 frases, estilo cyberpunk retro)
- `cat`: categoría
- `cover`: `"cover-<id>"` (placeholder; el usuario añade la imagen más tarde)
- `color`: color de acento
- `best`: `0` (se actualizará con scores reales)
- `plays`: `"0"` (placeholder)

Verificar: `grep '"<id>"' app/data/games.ts` devuelve la entrada.

### Paso 2 — Assets públicos

Si el juego viene de referencias:

```bash
mkdir -p public/games/<id>
cp references/started-games/<carpeta>/game.js public/games/<id>/game.js
# Si existe favicon:
cp references/started-games/<carpeta>/favicon.svg public/games/<id>/favicon.svg 2>/dev/null || true
```

Si no viene de referencias, crear `public/games/<id>/game.js` con la estructura mínima del paso 3.

Verificar: el archivo `public/games/<id>/game.js` existe.

### Paso 3 — Adaptar `public/games/<id>/game.js`

Tres modificaciones obligatorias al game.js (mínimas, sin refactorizar la lógica del juego):

**a) Canvas id** — Cambiar `document.getElementById('canvas')` (u otro selector) por `document.getElementById('av-<id>-canvas')`.

**b) API de ventana + loop controlable** — Reemplazar las últimas líneas del archivo (el `requestAnimationFrame` inicial) con:

```js
let _animId;
let _paused = false;
let _gameOverFired = false;

function _loop(ts) {
  // preservar lógica de dt existente
  if (!_paused) {
    update(dt);  // usar el nombre real de la función update del juego
    draw();      // usar el nombre real de la función draw del juego
  }
  _animId = requestAnimationFrame(_loop);
}

window.AV_<ID_UPPER> = {
  pause()   { _paused = true; },
  resume()  { _paused = false; },
  restart() { _gameOverFired = false; initGame(); },  // usar el nombre real de initGame
  destroy() { cancelAnimationFrame(_animId); },
};

initGame();
_animId = requestAnimationFrame(_loop);
```

Sustituir `<ID_UPPER>` por el id en SCREAMING_SNAKE_CASE (p.ej. `serpentina` → `AV_SERPENTINA`).

**c) Evento game-over** — En la función que termina el juego (equivalente a `killShip`/`gameOver`/etc.), justo cuando el estado pasa a game-over:

```js
if (!_gameOverFired) {
  _gameOverFired = true;
  window.dispatchEvent(new CustomEvent("av:gameover", { detail: { score } }));
}
```

**Opcional pero recomendado — Eventos de HUD en tiempo real:**

Si el juego actualiza score en cada ciclo, añadir tras cada actualización:

```js
window.dispatchEvent(new CustomEvent("av:scoreupdate", { detail: { score } }));
```

Si el juego tiene vidas, añadir cuando cambian:

```js
window.dispatchEvent(new CustomEvent("av:livesupdate", { detail: { lives } }));
```

Verificar: el archivo sigue siendo JS válido (sin errores de sintaxis).

### Paso 4 — Registrar el tipo global en `GamePlayer.tsx`

Añadir la declaración del nuevo `window.AV_<ID_UPPER>` al bloque `declare global` que ya existe en `GamePlayer.tsx`:

```ts
AV_<ID_UPPER>?: {
  pause(): void;
  resume(): void;
  restart(): void;
  destroy(): void;
};
```

### Paso 5 — Añadir rama en `GamePlayer.tsx`

El `GamePlayer` ya tiene el patrón completo para `asteroides`. Para el nuevo juego, seguir exactamente el mismo patrón:

**5a — Variable de detección** (junto a `const isAsteroides`):

```ts
const is<IdPascal> = id === "<id>";
```

**5b — `useEffect` de carga del script** (clonar el de asteroides, cambiando id y nombre de variable):

```ts
useEffect(() => {
  if (!is<IdPascal>) return;
  if (document.querySelector('script[src*="<id>"]')) return;
  const script = document.createElement("script");
  script.src = "/games/<id>/game.js";
  document.body.appendChild(script);
  return () => {
    window.AV_<ID_UPPER>?.destroy();
    document.body.removeChild(script);
  };
}, [is<IdPascal>]);
```

**5c — `useEffect` de eventos** (clonar el de asteroides):

```ts
useEffect(() => {
  if (!is<IdPascal>) return;
  const onGameOver = (e: Event) => {
    const ev = e as CustomEvent<{ score: number }>;
    setScore(ev.detail.score);
    setOver(true);
  };
  const onScoreUpdate = (e: Event) => {
    const ev = e as CustomEvent<{ score: number }>;
    setScore(ev.detail.score);
  };
  const onLivesUpdate = (e: Event) => {
    const ev = e as CustomEvent<{ lives: number }>;
    setLives(ev.detail.lives);
  };
  window.addEventListener("av:gameover", onGameOver);
  window.addEventListener("av:scoreupdate", onScoreUpdate);
  window.addEventListener("av:livesupdate", onLivesUpdate);
  return () => {
    window.removeEventListener("av:gameover", onGameOver);
    window.removeEventListener("av:scoreupdate", onScoreUpdate);
    window.removeEventListener("av:livesupdate", onLivesUpdate);
  };
}, [is<IdPascal>]);
```

**5d — Pausa/resume en `togglePause`** — Añadir rama junto a la de `isAsteroides`:

```ts
if (is<IdPascal>) {
  next ? window.AV_<ID_UPPER>?.pause() : window.AV_<ID_UPPER>?.resume();
}
```

**5e — Restart en `handleRestart`** — Añadir junto al de `isAsteroides`:

```ts
if (is<IdPascal>) window.AV_<ID_UPPER>?.restart();
```

**5f — Canvas en el JSX** — Dentro del bloque `crt-screen`, ampliar el condicional:

```tsx
{isAsteroides || is<IdPascal> ? (
  <canvas
    id="av-<id>-canvas"
    width={800}
    height={600}
    style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }}
  />
) : (
  /* placeholder existente */
)}
```

**5g — Flag para el score ticker** — Añadir `is<IdPascal>` a las condiciones que ya frenan el ticker de asteroides:

```ts
if (over || paused || isAsteroides || is<IdPascal>) return;
```

Y también:

```ts
if (isAsteroides || is<IdPascal>) return;
```

(en el useEffect que calcula `level`).

Verificar: `tsc --noEmit` sin errores.

### Paso 6 — Tabla `scores` en Supabase (si no existe)

Comprobar con `mcp__supabase__list_tables` si la tabla `scores` ya existe.

Si ya existe, saltar este paso.

Si no existe, aplicar la migración:

```sql
CREATE TABLE IF NOT EXISTS scores (
  id          uuid        DEFAULT gen_random_uuid() PRIMARY KEY,
  game        text        NOT NULL,
  player_name text        NOT NULL,
  score       integer     NOT NULL,
  user_id     uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at  timestamptz DEFAULT now()
);

ALTER TABLE scores ENABLE ROW LEVEL SECURITY;

CREATE POLICY "scores_select_authenticated"
  ON scores FOR SELECT TO authenticated USING (true);

CREATE POLICY "scores_insert_anon"
  ON scores FOR INSERT TO anon, authenticated WITH CHECK (true);
```

### Paso 7 — Smoke test

Instrucciones para el usuario (no automatizables):

1. Arrancar `next dev`.
2. Navegar a `/juego/<id>/jugar`.
3. Verificar que el canvas aparece y el juego responde a controles.
4. Verificar que PAUSA congela el juego y REANUDAR lo restaura.
5. Al llegar a game-over, el modal aparece con la puntuación real del canvas.
6. "GUARDAR PUNTUACIÓN" escribe en `localStorage.av_scores` y en Supabase `scores`.
7. "JUGAR DE NUEVO" reinicia sin recargar la página.
8. El leaderboard lateral muestra las puntuaciones filtradas por `<id>`.

---

## Reglas estrictas

- **No modificar la lógica del juego original.** Solo añadir las tres piezas de integración: canvas id, API de ventana, evento game-over.
- **No eliminar el guardado en localStorage.** Coexiste con Supabase.
- **No tocar otros juegos ya integrados.** Las ramas condicionales son aditivas.
- **No crear componentes nuevos.** `Leaderboard.tsx` ya es genérico; solo necesita `game="<id>"` como prop.
- **Si `tsc --noEmit` falla, arreglarlo antes de reportar el paso como completado.**
- **Las respuestas al usuario deben ser en el mismo idioma que el prompt inicial.**

---

## Variables de sustitución (recordatorio)

| Placeholder      | Ejemplo para "serpentina"     |
| ---------------- | ----------------------------- |
| `<id>`           | `serpentina`                  |
| `<IdPascal>`     | `Serpentina`                  |
| `<ID_UPPER>`     | `SERPENTINA`                  |
| `<carpeta>`      | `03-tetris` (carpeta en refs) |
| `av-<id>-canvas` | `av-serpentina-canvas`        |
| `AV_<ID_UPPER>`  | `AV_SERPENTINA`               |
