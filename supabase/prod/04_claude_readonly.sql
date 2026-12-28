-- PRODUCCIÓN · Opcional · Usuario de solo lectura para Claude (games y scores).
-- Lo ejecuta una persona en el SQL Editor de prod. No es migración: no existe en dev.
-- Sustituye <PASSWORD> solo en el SQL Editor, nunca en este archivo.
begin;

-- 1) ROL: solo permisos. No puede iniciar sesión.
create role app_readonly with
  nologin nosuperuser nocreatedb nocreaterole noreplication nobypassrls;

grant connect on database postgres to app_readonly;
grant usage on schema public to app_readonly;
grant select on public.games, public.scores to app_readonly;

create policy "games_select_readonly"
  on public.games for select to app_readonly using (true);
create policy "scores_select_readonly"
  on public.scores for select to app_readonly using (true);

-- 2) USUARIO + CONTRASEÑA: inicia sesión y hereda el rol.
--    Sustituye <PASSWORD> antes de ejecutar. NO es la contraseña de la BD de Supabase.
create user claude_readonly with
  password '<PASSWORD>'
  inherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls
  connection limit 5;

grant app_readonly to claude_readonly;

-- Van en el usuario: estos ajustes no se heredan del rol.
-- Son defensa extra; el límite real son los permisos.
alter user claude_readonly set default_transaction_read_only = on;
alter user claude_readonly set statement_timeout = '15s';
alter user claude_readonly set idle_in_transaction_session_timeout = '30s';

commit;

-- REVOCAR (descomentar lo necesario)
-- -- Corte inmediato de nuevas conexiones
-- alter user claude_readonly nologin;
-- select pg_terminate_backend(pid) from pg_stat_activity where usename = 'claude_readonly';
--
-- -- Eliminar solo el usuario (el rol queda para otros)
-- drop user claude_readonly;
--
-- -- Eliminar también el rol
-- begin;
-- drop policy "games_select_readonly" on public.games;
-- drop policy "scores_select_readonly" on public.scores;
-- revoke all on public.games, public.scores from app_readonly;
-- revoke all on schema public from app_readonly;
-- revoke all on database postgres from app_readonly;
-- drop role app_readonly;
-- commit;
