-- SPEC 15: insertar scores exige sesión y user_id propio. Aplicada en dev.
-- En prod ya va incluida en supabase/prod/01_schema.sql: no ejecutar allí.
drop policy if exists "scores_insert_anon" on public.scores;

create policy "scores_insert_own"
  on public.scores for insert
  to authenticated
  with check (user_id = (select auth.uid()));

revoke all on public.scores, public.games from anon, authenticated;
grant select on public.scores, public.games to anon, authenticated;
grant insert on public.scores to authenticated;
