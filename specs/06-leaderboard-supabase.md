# SPEC 06 — Leaderboard con Supabase

> **Status:** Implementado
> **Depends on:** SPEC 04, SPEC 05
> **Date:** 2026-11-28
> **Objective:** Crear la tabla `scores` en Supabase, guardar puntuaciones desde el modal de game-over de Asteroides, y mostrar un leaderboard global + por juego integrado en home y en la página del juego, visible solo para usuarios autenticados.

---

## Scope

**In:**

- Migración SQL: tabla `scores` en Supabase con RLS.
- Capa de datos en `lib/supabase/scores.ts`: `saveScore()` y `getLeaderboard()`.
- Modificar el modal de game-over en `GamePlayer.tsx` para guardar también en Supabase (además de localStorage).
- Componente `components/Leaderboard.tsx`: vista global + vista por juego (pestaña/filtro), con guard de autenticación.
- Integrar `<Leaderboard />` en la home page.
- Adaptar el layout de la página `/juego/[id]` a dos columnas: canvas+HUD a la izquierda, leaderboard a la derecha.
- Integrar `<Leaderboard game="asteroides" />` como columna derecha en la página `/juego/[id]`.

**Out of scope:**

- Autenticación (login/register UI) — spec futuro.
- Leaderboard para juegos distintos de `"asteroides"` — cada juego en su propio spec.
- Eliminar el guardado en `localStorage` — sigue coexistiendo como fallback local.
- Paginación del leaderboard — se muestran los top 10.
- Edición o borrado de scores.
- Supabase Realtime (actualización en vivo) — spec futuro.

---

## Data model

### Tabla Supabase: `scores`

```sql
CREATE TABLE scores (
  id          uuid        DEFAULT gen_random_uuid() PRIMARY KEY,
  game        text        NOT NULL,
  player_name text        NOT NULL,
  score       integer     NOT NULL,
  user_id     uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at  timestamptz DEFAULT now()
);
```

**RLS policies:**

```sql
-- Solo usuarios autenticados pueden leer
CREATE POLICY "scores_select_authenticated"
  ON scores FOR SELECT
  TO authenticated
  USING (true);

-- Cualquiera puede insertar (el jugador no necesita estar logado para guardar)
CREATE POLICY "scores_insert_anon"
  ON scores FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);
```

### Capa de datos: `lib/supabase/scores.ts`

```ts
export type Score = {
  id: string;
  game: string;
  player_name: string;
  score: number;
  created_at: string;
};

export async function saveScore(game: string, score: number, playerName: string): Promise<void>;

export async function getLeaderboard(game?: string, limit?: number): Promise<Score[]>;
```

---

## Implementation plan

1. **Migración SQL** — Aplicar vía Supabase MCP (`apply_migration`) la DDL de la tabla `scores` con las dos RLS policies. Verificar: `list_tables` muestra `scores`; las policies aparecen en el dashboard de Supabase.

2. **Capa de datos** — Crear `lib/supabase/scores.ts` con:
   - `saveScore(game, score, playerName)`: usa el cliente browser (`lib/supabase/client.ts`) para hacer `.from('scores').insert(...)`.
   - `getLeaderboard(game?, limit = 10)`: usa el cliente servidor (`lib/supabase/server.ts`) para hacer `.from('scores').select(...).order('score', { ascending: false }).limit(limit)`, con `.eq('game', game)` si se pasa el parámetro.
     Verificar: `tsc --noEmit` sin errores.

3. **Modificar `GamePlayer.tsx`** — En el handler de "GUARDAR PUNTUACIÓN" del modal, después de escribir en `localStorage`, llamar también a `saveScore(id, score, name)` importado de `lib/supabase/scores.ts`. Manejar el error silenciosamente (no bloquea el guardado local si Supabase falla). Verificar: al guardar en el modal, aparece una nueva fila en la tabla `scores` de Supabase.

4. **Componente `Leaderboard`** — Crear `components/Leaderboard.tsx` como Server Component:
   - Recibe prop opcional `game?: string`.
   - Llama a `getLeaderboard(game)` para obtener los datos.
   - Si el usuario no está autenticado (chequeado con el cliente servidor), renderiza un mensaje: `"Inicia sesión para ver el ranking"`.
   - Si está autenticado, renderiza una tabla con columnas: Rank, Jugador, Puntuación, Juego (solo en vista global), Fecha.
   - Cuando `game` está definido: cabecera "Top 10 — [nombre juego]".
   - Cuando `game` es undefined: cabecera "Ranking global" con todas las partidas.
     Verificar: `tsc --noEmit` sin errores.

5. **Integrar en home** — En la home page (`app/page.tsx` o equivalente), añadir `<Leaderboard />` en una sección después del listado de juegos. Verificar: la sección aparece en `/`.

6. **Adaptar layout de la página de juego** — En `app/juego/[id]/page.tsx`, cambiar el contenedor principal a un layout de dos columnas (`flex` o `grid`): columna izquierda para el canvas+HUD (ocupa el ancho actual), columna derecha fija para el leaderboard. La columna derecha debe tener scroll propio si el ranking supera la altura del canvas. Verificar: en `/juego/asteroides` el canvas y el leaderboard aparecen en paralelo sin que el canvas se deforme.

7. **Smoke test** — Con `next dev`:
   - Jugar Asteroides, perder, guardar puntuación con un nombre → nueva fila en Supabase `scores`.
   - Como usuario no autenticado: se muestra el mensaje de "Inicia sesión".
   - Como usuario autenticado (vía Supabase dashboard session o test user): se muestra la tabla con los scores.
   - El leaderboard global en home y el filtrado por juego en `/juego/asteroides` muestran datos correctos.

- En `/juego/asteroides` el canvas y el leaderboard aparecen en columnas paralelas; el canvas no se deforma.
  - `localStorage.av_scores` sigue funcionando — no hay regresión.

---

## Acceptance criteria

- [ ] La tabla `scores` existe en Supabase con columnas `id`, `game`, `player_name`, `score`, `user_id`, `created_at`.
- [ ] RLS habilitado: SELECT solo para `authenticated`; INSERT para `anon` y `authenticated`.
- [ ] `lib/supabase/scores.ts` exporta `saveScore` y `getLeaderboard` sin errores de tipos.
- [ ] Al guardar en el modal de game-over de Asteroides, aparece una fila en la tabla `scores` de Supabase.
- [ ] `localStorage.av_scores` sigue escribiéndose — no hay regresión.
- [ ] `<Leaderboard />` sin prop muestra vista global (todos los juegos) en home.
- [ ] `<Leaderboard game="asteroides" />` muestra vista filtrada en `/juego/asteroides`.
- [ ] Usuario no autenticado ve el mensaje "Inicia sesión para ver el ranking".
- [ ] `tsc --noEmit` no produce errores.
- [ ] `next dev` arranca sin errores de consola nuevos.

---

## Decisions

- **Sí: INSERT sin auth requerido.** El flujo de guardar score no debe bloquearse por no estar logado; RLS permite `anon` en INSERT. Ver solo autenticados es la restricción de lectura.
- **No: eliminar localStorage.** Sigue como fallback local; migración completa a Supabase en spec futuro.
- **Sí: Server Component para Leaderboard.** Los datos se leen en servidor; el guard de auth también corre en servidor. No se expone la query al cliente.
- **Sí: `user_id` nullable en la tabla.** Mientras auth no está implementado, los scores se guardan sin `user_id`. La columna acepta NULL para no bloquear los inserts anónimos.
- **No: Realtime.** Añade complejidad sin beneficio inmediato; spec futuro.
- **No: paginación.** Top 10 es suficiente para el MVP; se añade si el volumen lo requiere.
- **Sí: auth en spec separado.** El guard de autenticación en el Leaderboard estará funcional en cuanto el spec de auth esté implementado; hasta entonces siempre muestra el mensaje de "Inicia sesión".

---

## Identified risks

- **Auth no implementado:** El leaderboard mostrará siempre el mensaje de "Inicia sesión" hasta que el spec de auth esté listo. No es un bug — es el estado esperado.
- **Error silencioso en Supabase insert:** Si el cliente Supabase falla (red, RLS mal configurada), el score se pierde en DB pero se guarda en localStorage. El jugador no recibe feedback. Mitigación: loggear el error en consola durante desarrollo.
- **Server Component con cookies en Next.js 16:** `cookies()` es async en esta versión; `lib/supabase/server.ts` ya lo gestiona con `await cookies()` (establecido en SPEC 04).
