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

## Agents

- **`game-planner`** (`.claude/agents/game-planner.md`) — decide qué juego añadir a continuación. Analiza el catálogo, propone candidatos que llenen huecos de género/mecánica, y mantiene el backlog en `references/game-suggestions-todo.md`. Usar cuando se quiera idear o priorizar el próximo juego; para implementarlo, usar `/add-game <id>`.
- **`game-jam`** (`.claude/agents/game-jam.md`) — dado un **juego concreto** que el usuario quiere implementar, genera ≥2 specs completos (variantes de diseño) en `specs/game-jam/<game-id>/`, en formato 07/08/09 y `Status: Draft`. No inventa juegos al azar; trabaja con el juego que se le proporciona. No implementa; para implementar la variante elegida, usar `/add-game <game-id>`.
- **`skin-designer`** (`.claude/agents/skin-designer.md`) — garantiza que cada juego tenga ≥3 skins (default, neon, retro) legibles en modo oscuro. Audita el catálogo, monta el sistema de CSS variables (`--g-*`), añade el selector en `GamePlayer.tsx` y refactoriza los colores inline de cada `game.js`. A diferencia de los otros agentes, **implementa directamente**. Usar cuando se quiera añadir, revisar o corregir los skins de los juegos.
- **`mobile-porter`** (`.claude/agents/mobile-porter.md`) — porta un juego concreto a mobile siguiendo el patrón de SPEC 10: añade su mapeo táctil en `TouchControls.tsx`, la clase de aspect-ratio del CRT en `GamePlayer.tsx` y el escalado del canvas en `globals.css`. Recibe el ID como `$ARGUMENTS` e **implementa directamente**. Usar tras integrar un juego nuevo con `/add-game` para hacerlo jugable en pantalla táctil.

## Architecture

App Router structure under `app/`. Root layout at `app/layout.tsx` uses `LayoutProps<"/">` (Next 16 typed layout props). Fonts loaded via `next/font/google`.

`next.config.ts` enables `agentFeedback`, `cacheComponents`, and `partialPrefetching` experimentals.

### Key directories

- `app/data/games.ts` — catálogo de juegos (`GAMES[]`) y `IMPLEMENTED` set con los IDs activos
- `app/components/` — componentes compartidos (`GameCard`, `Leaderboard`, `Nav`, `MiniCard`, etc.)
- `app/juego/[id]/` — detalle del juego; `jugar/GamePlayer.tsx` orquesta el canvas y los eventos
- `app/salon/` — Salón de la Fama (top scores globales desde Supabase)
- `lib/supabase/` — cliente browser (`client.ts`), servidor (`server.ts`), helpers de scores (`scores.ts`, `scores-server.ts`)
- `public/games/` — archivos JS de cada juego canvas (`asteroides/`, `tetris/`, `arkanoid/`, `serpentina/`)
- `specs/` — especificaciones markdown por feature (01–09 completadas)

### Games

Juegos registrados en `GAMES[]` (10 total). Ver catálogo completo en `@references/implemented-games.md`.

### GamePlayer pattern

`GamePlayer.tsx` carga el JS del juego vía `<Script>`, escucha eventos custom (`av:score`, `av:lives`, `av:level`, `av:gameover`) del canvas, y expone controles mediante `window.AV_<GAMEID>` (`pause`, `resume`, `restart`, `destroy`). Al nuevo juego hay que declarar su interfaz en el `declare global` de `GamePlayer.tsx` y añadirlo al `IMPLEMENTED` set.

### Leaderboard

`Leaderboard.tsx` acepta `gameId` y muestra scores reales desde Supabase (server component via `scores-server.ts`). Para juegos no implementados se usan scores generados con `seededScores()` de `games.ts`.

## Workflow

This project uses **spec-driven design** via `/spec` and `/spec-impl` skills. Features should be specced before implementation. Specs se guardan en `specs/` con numeración secuencial (ej. `10-nuevo-feature.md`).
