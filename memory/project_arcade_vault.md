---
name: project-arcade-vault
description: Stack, arquitectura clave y patrones de integración de juegos canvas + leaderboard Supabase en Arcade Vault
metadata:
  type: project
---

Arcade Vault es una plataforma de juegos retro en Next.js 16 (App Router) + React 19 + Tailwind v4 + Supabase.

**Why:** Proyecto educativo (Udemy) con diseño spec-driven. Cada juego o feature tiene su propio spec en `specs/`.

**How to apply:** Seguir siempre el flujo `/spec` → `/spec-impl` → `/add-game` para nuevas features.

## Patrones establecidos (SPEC 05 + 06)

### Integración de juego canvas

- El JS del juego va en `public/games/<id>/game.js` (cargado dinámicamente vía `<script>`, no como módulo ESM).
- El canvas usa el id `av-<id>-canvas`.
- El juego expone `window.AV_<ID_UPPER>` con `pause/resume/restart/destroy`.
- Emite `CustomEvent` en `window`: `av:gameover` (`{score}`), `av:scoreupdate` (`{score}`), `av:livesupdate` (`{lives}`).
- `GamePlayer.tsx` detecta el juego con `const is<Id> = id === "<id>"` y añade ramas condicionales para carga de script, eventos y controles.

### Leaderboard Supabase

- Tabla `scores` en Supabase con RLS: SELECT solo `authenticated`, INSERT para `anon` y `authenticated`.
- `lib/supabase/scores.ts` → `saveScore()` (cliente browser).
- `lib/supabase/scores-server.ts` → `getLeaderboard(game?, limit=10)` (cliente servidor).
- `app/components/Leaderboard.tsx` es un Server Component genérico; acepta `game?: string`.
- En la página de juego (`app/juego/[id]/page.tsx`) se pasa el leaderboard como prop a `GamePlayer`.

### Skill de integración

- `/add-game` en `.claude/skills/add-game/SKILL.md` guía el proceso completo en 7 pasos.
- Juegos de referencia disponibles en `references/started-games/` (02-asteroids, 03-tetris, 04-arkanoid).
