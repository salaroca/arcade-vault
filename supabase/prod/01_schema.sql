-- PRODUCCIÓN · 1/3 · Esquema (estado final de dev).
-- Ejecutar en el SQL Editor de prod. Todo o nada: si algo falla, no queda nada aplicado.
begin;

-- Protección: aborta si el proyecto ya tiene estas tablas (p. ej. si es dev).
do $$
begin
  if to_regclass('public.scores') is not null or to_regclass('public.games') is not null then
    raise exception 'ABORTADO: scores/games ya existen. ¿Seguro que estás en PRODUCCIÓN?';
  end if;
end
$$;

-- Tablas
create table public.games (
  id         text primary key,
  title      text not null,
  created_at timestamptz default now()
);

create table public.scores (
  id          uuid primary key default gen_random_uuid(),
  game        text not null,
  player_name text not null,
  score       integer not null,
  user_id     uuid references auth.users (id) on delete set null,
  created_at  timestamptz default now()
);

create index idx_scores_user_id on public.scores (user_id);

-- RLS: lectura pública; insertar solo con sesión y a nombre propio; sin update/delete.
alter table public.games enable row level security;
alter table public.scores enable row level security;

create policy "games_select_all"
  on public.games for select
  to anon, authenticated
  using (true);

create policy "scores_select_all"
  on public.scores for select
  to anon, authenticated
  using (true);

create policy "scores_insert_own"
  on public.scores for insert
  to authenticated
  with check (user_id = (select auth.uid()));

-- Permisos explícitos: no dependen de los que prod dé por defecto.
revoke all on public.scores, public.games from anon, authenticated;
grant select on public.scores, public.games to anon, authenticated;
grant insert on public.scores to authenticated;
grant all on public.scores, public.games to service_role;

-- RLS automático en tablas nuevas de public. Supabase puede haberlo creado ya.
do $outer$
begin
  if to_regprocedure('public.rls_auto_enable()') is null then
    execute $create$
      create function public.rls_auto_enable()
      returns event_trigger
      language plpgsql
      security definer
      set search_path to 'pg_catalog'
      as $fn$
      declare
        cmd record;
      begin
        for cmd in
          select *
          from pg_event_trigger_ddl_commands()
          where command_tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
            and object_type in ('table', 'partitioned table')
            and schema_name = 'public'
        loop
          begin
            -- object_identity ya viene cualificado y entrecomillado
            execute format('alter table if exists %s enable row level security', cmd.object_identity);
          exception when others then
            raise log 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
          end;
        end loop;
      end;
      $fn$
    $create$;
  end if;

  if not exists (select 1 from pg_event_trigger where evtname = 'ensure_rls') then
    create event trigger ensure_rls on ddl_command_end
      when tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      execute function public.rls_auto_enable();
  end if;
end
$outer$;

revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

commit;
