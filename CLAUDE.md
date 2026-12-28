# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

No test suite configured yet.

## Stack

- **Next.js 16** (App Router) — breaking changes vs prior versions; check `node_modules/next/dist/docs/` before writing Next-specific code
- **React 19**
- **TypeScript**
- **Tailwind CSS v4** — imported via `@import "tailwindcss"` and configured through `@theme` blocks in CSS, not `tailwind.config.js`
- **Turbopack** in dev (CSS processed via `@tailwindcss/turbopack`)
- **Supabase** — `scores` table stores game leaderboard entries (`id`, `game`, `player_name`, `score`, `created_at`)

## Skills

Usa siempre `/frontend-design` para hacer interfaz de usuario.
Usa `/add-game` para integrar un nuevo juego canvas en la plataforma.
Usa `/spec` y `/spec-impl` para diseñar e implementar cualquier feature antes de codificar.
Usa `/spec-imp-game <NN-spec | game-id>` para implementar un spec de juego y, al terminar, encadenar automáticamente skin-designer + mobile-porter.

## Agents

Breve descripción de cada agente; el detalle vive en su archivo de definición.

- **`game-planner`** — decide y prioriza el próximo juego del catálogo; mantiene el backlog en `references/game-suggestions-todo.md`. Ver `.claude/agents/game-planner.md`.
- **`game-jam`** — dado un juego concreto, genera ≥2 specs variantes (`Status: Draft`) en `specs/game-jam/<game-id>/`. No implementa. Ver `.claude/agents/game-jam.md`.
- **`skin-designer`** — aplica los 3 skins (default/neon/retro) a un juego; implementa directamente. Ver `.claude/agents/skin-designer.md`.
- **`mobile-porter`** — porta un juego a táctil siguiendo SPEC 10 (`TouchControls.tsx`, `GamePlayer.tsx`, `globals.css`); implementa directamente. Ver `.claude/agents/mobile-porter.md`.
- **`game-performance-booster`** — elimina re-renders de React en páginas de juego (patrón SPEC 12/13: score/lives/level a `useRef`+DOM, memoización); specea y luego implementa. Ver `.claude/agents/game-performance-booster.md`.

## Architecture

App Router structure under `app/`. Root layout at `app/layout.tsx` uses `LayoutProps<"/">` (Next 16 typed layout props). Fonts loaded via `next/font/google`.

`next.config.ts` enables `agentFeedback`, `cacheComponents`, and `partialPrefetching` experimentals.

### Key directories

- `app/data/games.ts` — catálogo de juegos (`GAMES[]`) y `IMPLEMENTED` set con los IDs activos
- `app/components/` — componentes compartidos (`GameCard`, `Leaderboard`, `Nav`, `MiniCard`, etc.)
- `app/juego/[id]/` — detalle del juego; `jugar/GamePlayer.tsx` orquesta el canvas y los eventos
- `app/salon/` — Salón de la Fama (top scores globales desde Supabase)
- `lib/supabase/` — cliente browser (`client.ts`), servidor (`server.ts`), helpers de scores (`scores.ts`, `scores-server.ts`)
- `public/games/` — archivos JS de cada juego canvas estilo `<Script>` (`asteroides/`, `tetris/`, `arkanoid/`, `serpentina/`)
- `components/games/` — juegos implementados como componente React (ver Frogger en `FroggerGame.tsx`)
- `app/games/<id>/` — ruta propia de los juegos React (ej. `app/games/frogger/play`)
- `specs/` — especificaciones markdown por feature (01–13 completadas) + `specs/game-jam/<id>/` con variantes de diseño en borrador

### Games

Juegos registrados en `GAMES[]` (11 total). `IMPLEMENTED` activos: asteroides, tetris, arkanoid, serpentina, frogger. Ver catálogo completo en `@references/implemented-games.md`.

### GamePlayer pattern

Dos patrones conviven:

1. **Canvas `<Script>` (mayoría)** — `GamePlayer.tsx` carga el JS del juego desde `public/games/<id>/game.js`, escucha eventos custom (`av:score`, `av:lives`, `av:level`, `av:gameover`) y expone controles mediante `window.AV_<GAMEID>` (`pause`, `resume`, `restart`, `destroy`). Cubre asteroides, tetris, arkanoid y serpentina; al añadir uno hay que declarar su interfaz en el `declare global` de `GamePlayer.tsx` y meterlo en `IMPLEMENTED`.
2. **Componente React (Frogger)** — `components/games/FroggerGame.tsx` con ruta propia en `app/games/frogger/play`; no pasa por `GamePlayer.tsx`. Patrón introducido en el refactor de performance (SPEC 12/13).

### Leaderboard

`Leaderboard.tsx` acepta `gameId` y muestra scores reales desde Supabase (server component via `scores-server.ts`). Para juegos no implementados se usan scores generados con `seededScores()` de `games.ts`.

## Entornos Supabase

- **Dev**: proyecto de trabajo de Claude y único accesible por MCP (`project_ref` en `.mcp.json`).
- **Prod**: lo gestiona el usuario desde el dashboard; guía en `supabase/prod/README.md`. Claude solo puede leer `games` y `scores`, y solo cuando el usuario lo pida:
  - Único acceso: `/opt/homebrew/opt/libpq/bin/psql -X -w "service=arcade_prod_ro" -c "select ..."` (usuario `claude_readonly`).
  - Solo `SELECT`. Nunca escribir, desactivar `default_transaction_read_only` ni usar otro usuario.
  - Nunca mostrar `~/.pgpass` ni pedir credenciales. El MCP sigue apuntando solo a dev.
- **Toda modificación de la BD de dev va por migración, sin excepciones**: esquema, RLS, grants, funciones, índices y datos de catálogo (ej. filas de `games`).
  1. Escribir el SQL en `supabase/migrations/<version>_<nombre>.sql`.
  2. Aplicar ese mismo SQL en dev con `mcp__supabase__apply_migration` (`name` = `<nombre>`).
  3. `mcp__supabase__list_migrations` → renombrar el archivo con la `version` registrada, para que repo y dev coincidan.
  4. El usuario ejecuta el archivo en prod.
- Excepción: `supabase/prod/04_claude_readonly.sql` (rol y usuario de lectura) existe solo en prod y no va por migración.
- `mcp__supabase__execute_sql`: **solo lectura** (`SELECT`). Nunca DDL ni `INSERT`/`UPDATE`/`DELETE`. Tampoco cambios desde el dashboard de dev.
- No editar una migración ya aplicada: corregir con otra nueva.
- Las migraciones deben valer para prod: sin datos de prueba ni IDs exclusivos de dev.
- Base de prod: `supabase/prod/01_schema.sql` + `02_data.sql` (ya incluyen todo hasta `20261228171052_harden_scores`, esta inclusive). En prod solo se ejecutan las posteriores.

## Workflow

This project uses **spec-driven design** via `/spec` and `/spec-impl` skills. Features should be specced before implementation. Specs se guardan en `specs/` con numeración secuencial (ya van hasta `13-gameplayer-performance.md`); las variantes de diseño de juegos generadas por `game-jam` viven en `specs/game-jam/<id>/`.
