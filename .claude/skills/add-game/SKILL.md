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
- El slug es `NN-<id>-canvas-leaderboard.md` (p.ej. `08-arkanoid-canvas-leaderboard.md`).
- Rellenar todas las secciones del template: header, scope, data model, implementation plan, acceptance criteria, decisions, risks.
  - **Status:** `Draft` (el usuario lo cambia a `Aprobado`/`Implementado` tras revisar).
  - **Depends on:** indicar los specs de los que depende (mínimo SPEC 05 y SPEC 06 como referencia de patrón).
  - En el **implementation plan** usar los mismos pasos de la Fase 3 de este skill como base.
  - En **decisions** documentar al menos: por qué se usa `<script>` dinámico en lugar de import ESM, si se reutiliza o no la tabla `scores` existente, si el leaderboard se muestra en la página del juego, y si el canvas es landscape o portrait.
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
4. **Canvas id y dimensiones**: ¿Cuál debe ser el `id` del `<canvas>`? Recomendación: `av-<game-id>-canvas`. ¿Cuáles son las dimensiones internas del canvas (`width × height`)? Un canvas landscape típico es 800×600; un canvas portrait (como Tetris) es 300×600.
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
- `cover`: `"cover-<id>"` (se creará la clase CSS en el Paso 2b)
- `color`: color de acento
- `best`: `0` (los datos reales se leen de Supabase en tiempo real)
- `plays`: `"0"` (ídem)

Verificar: `grep '"<id>"' app/data/games.ts` devuelve la entrada.

### Paso 2 — Assets públicos y cover art CSS

**2a — Copiar el JS:**

Si el juego viene de referencias:

```bash
mkdir -p public/games/<id>
cp references/started-games/<carpeta>/game.js public/games/<id>/game.js
cp references/started-games/<carpeta>/favicon.svg public/games/<id>/favicon.svg 2>/dev/null || true
```

Si no viene de referencias, crear `public/games/<id>/game.js` con la estructura mínima del paso 3.

Verificar: el archivo `public/games/<id>/game.js` existe.

**2b — Cover art CSS:**

Añadir la clase `.cover-<id>` en `app/globals.css`, justo antes del comentario `/* ===== detail screen ===== */`. Crear un diseño CSS puro coherente con los otros covers del proyecto (gradientes, radial-gradient, formas geométricas). Ejemplo de estructura:

```css
.cover-<id > {
  background: /* fondo oscuro temático */;
}
.cover-<id > ::after {
  content: "";
  position: absolute;
  inset: 0;
  background: /* elementos decorativos con var(--cyan), var(--magenta), etc. */;
  filter: drop-shadow(0 0 8px rgba(0, 245, 255, 0.4));
}
```

Verificar: la card del juego en `/biblioteca` muestra el cover con color.

### Paso 3 — Adaptar `public/games/<id>/game.js`

Modificaciones obligatorias al game.js (mínimas, sin refactorizar la lógica del juego):

**a) Canvas id** — Cambiar el selector del canvas principal al id correcto:

```js
// antes:
const canvas = document.getElementById("canvas"); // o 'board', u otro
// después:
const canvas = document.getElementById("av-<id>-canvas");
```

**b) Defensive null-checks para elementos DOM externos** — Si el game.js original referencia elementos del DOM que solo existen en su HTML de referencia (HUD, overlays, botones, toggles de tema, etc.) y que NO existen en el layout Next.js, hacer todas las referencias defensivas con optional chaining o guards:

```js
// En lugar de:
scoreEl.textContent = score;
overlay.classList.remove("hidden");
restartBtn.addEventListener("click", init);

// Usar:
if (scoreEl) scoreEl.textContent = score;
overlay?.classList.remove("hidden");
restartBtn?.addEventListener("click", init);
```

Si el juego tiene un canvas secundario (p.ej. preview de siguiente pieza), hacerlo defensivo al inicio de la función que lo usa:

```js
function drawNext() {
  if (!nextCtx) return;
  // ...
}
```

Eliminar completamente cualquier código que no pueda hacerse defensivo y no sea esencial para el juego (p.ej. bloques de tema claro/oscuro, event listeners de elementos que no existen).

**c) API de ventana + loop controlable** — Añadir el flag `_gameOverFired` y la API `window.AV_<ID_UPPER>`. Si el juego ya tiene su propia función de pausa, envolverla; si no, añadir la lógica al loop:

```js
let _gameOverFired = false;

window.AV_<ID_UPPER> = {
  pause()   { /* pausar el loop del juego */ },
  resume()  { /* reanudar el loop */ },
  restart() { _gameOverFired = false; /* reiniciar estado */ },
  destroy() { cancelAnimationFrame(animId); },
};

// Arrancar el juego:
init();
```

**d) Evento game-over** — En la función que termina el juego, dispatch del evento custom:

```js
if (!_gameOverFired) {
  _gameOverFired = true;
  window.dispatchEvent(new CustomEvent("av:gameover", { detail: { score } }));
}
```

**e) Eventos de HUD en tiempo real** — En la función que actualiza el marcador (`updateHUD` o equivalente), añadir al final:

```js
window.dispatchEvent(new CustomEvent("av:scoreupdate", { detail: { score } }));
// Si el juego tiene vidas (o nivel que se quiere mostrar en el slot de vidas):
window.dispatchEvent(new CustomEvent("av:livesupdate", { detail: { lives } }));
```

Verificar: `node --check public/games/<id>/game.js` sin errores de sintaxis.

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

**5f — Canvas en el JSX** — Dentro del bloque `crt-screen`, ampliar el condicional. El CRT siempre es landscape (4:3) igual que Asteroides. Lo que cambia es cómo el canvas ocupa ese CRT:

- **Canvas landscape** (ej. 800×600, ratio 4:3): llena el CRT completamente.
- **Canvas portrait** (ej. 300×600, ratio 1:2): se centra horizontalmente dentro del CRT landscape. El ancho CSS debe ser `37.5%` del CRT para mantener bloques cuadrados (derivado de: `crt_height / 2 = crt_width × 3/8 = 37.5%`).

```tsx
{isAsteroides || is<IdPascal> ? (
  <canvas
    id={is<IdPascal> ? "av-<id>-canvas" : "av-game-canvas"}
    width={is<IdPascal> ? <canvas_w> : 800}
    height={is<IdPascal> ? <canvas_h> : 600}
    style={
      is<IdPascal> && <es_portrait>
        ? {
            // Canvas portrait: centrado en CRT landscape
            position: "absolute",
            top: 0,
            bottom: 0,
            left: "50%",
            transform: "translateX(-50%)",
            height: "100%",
            width: "37.5%",
            display: "block",
          }
        : {
            // Canvas landscape: llena el CRT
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

**5g — Flag para el score ticker** — Añadir `is<IdPascal>` a las dos condiciones que frenan el ticker de score y el cálculo de nivel:

```ts
if (over || paused || isAsteroides || is<IdPascal>) return;
// ...
if (isAsteroides || is<IdPascal>) return;
```

Verificar: `tsc --noEmit` sin errores.

### Paso 6 — Supabase: tabla `scores` y registro en `games`

**6a — Tabla `scores`** — Comprobar con `mcp__supabase__list_tables` si ya existe.

Si ya existe, saltar la migración DDL.

Si no existe, aplicar:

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

**6b — Registro en la tabla `games`** — Insertar siempre una fila con el id y título del nuevo juego:

```sql
INSERT INTO games (id, title)
VALUES ('<id>', '<TITLE>')
ON CONFLICT (id) DO NOTHING;
```

Verificar: `SELECT * FROM games WHERE id = '<id>'` devuelve la fila.

### Paso 7 — Smoke test

Instrucciones para el usuario (no automatizables):

1. Arrancar `next dev`.
2. Navegar a `/biblioteca` — verificar que la card del juego aparece con cover art CSS.
3. Navegar a `/juego/<id>/jugar`.
4. Verificar que el canvas aparece y el juego responde a controles.
5. Verificar que PAUSA congela el juego y REANUDAR lo restaura.
6. Al llegar a game-over, el modal aparece con la puntuación real del canvas.
7. "GUARDAR PUNTUACIÓN" escribe en `localStorage.av_scores` y en Supabase `scores`.
8. "JUGAR DE NUEVO" reinicia sin recargar la página.
9. El leaderboard lateral muestra las puntuaciones filtradas por `<id>`.
10. Navegar a `/juego/<id>` — verificar que "PARTIDAS" y "MEJOR GLOBAL" muestran datos reales de Supabase tras guardar al menos una puntuación.

---

## Reglas estrictas

- **No modificar la lógica del juego original.** Solo añadir las piezas de integración: canvas id, null-checks defensivos, API de ventana, evento game-over.
- **No eliminar el guardado en localStorage.** Coexiste con Supabase.
- **No tocar otros juegos ya integrados.** Las ramas condicionales son aditivas.
- **No crear componentes nuevos.** `Leaderboard.tsx` ya es genérico; solo necesita `game="<id>"` como prop.
- **El CRT siempre es landscape (4:3).** Para juegos portrait, el canvas se centra dentro del CRT con `width: 37.5%`. No añadir clases modificadoras al `.crt`.
- **Si `tsc --noEmit` falla, arreglarlo antes de reportar el paso como completado.**
- **Las respuestas al usuario deben ser en el mismo idioma que el prompt inicial.**

---

## Variables de sustitución (recordatorio)

| Placeholder      | Ejemplo para "tetris"               |
| ---------------- | ----------------------------------- |
| `<id>`           | `tetris`                            |
| `<IdPascal>`     | `Tetris`                            |
| `<ID_UPPER>`     | `TETRIS`                            |
| `<carpeta>`      | `03-tetris` (carpeta en refs)       |
| `av-<id>-canvas` | `av-tetris-canvas`                  |
| `AV_<ID_UPPER>`  | `AV_TETRIS`                         |
| `<canvas_w>`     | `300` (landscape) / `800`           |
| `<canvas_h>`     | `600`                               |
| `<es_portrait>`  | `true` si ratio 1:2, `false` si 4:3 |
