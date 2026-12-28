-- PRODUCCIÓN · 2/3 · Catálogo (5 juegos). Repetible.
-- Sin scores: prod arranca con el leaderboard vacío.
begin;

insert into public.games (id, title, created_at) values
  ('asteroides', 'ASTEROIDES', '2026-11-28 18:40:43.295048+00'),
  ('tetris', 'TETRIS', '2026-12-02 17:10:01.479668+00'),
  ('arkanoid', 'ARKANOID', '2026-12-02 17:53:49.738619+00'),
  ('serpentina', 'SERPENTINA', '2026-12-03 16:16:05.425427+00'),
  ('frogger', 'FROGGER', '2026-12-07 22:44:21.770271+00')
on conflict (id) do nothing;

commit;
