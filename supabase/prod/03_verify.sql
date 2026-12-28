-- PRODUCCIÓN · 3/3 · Verificación (solo lectura). Todas las filas deben decir OK.
with checks (n, comprobacion, ok) as (
  select 1, 'games: 5 filas', (select count(*) = 5 from public.games)
  union all
  select 2, 'scores: vacía', (select count(*) = 0 from public.scores)
  union all
  select 3, 'RLS activo en games y scores',
    (select count(*) = 2 from pg_class
     where oid in ('public.games'::regclass, 'public.scores'::regclass) and relrowsecurity)
  union all
  select 4, 'políticas: exactamente las 3 esperadas',
    (select coalesce(array_agg(policyname || ':' || cmd order by policyname), '{}')
          = array['games_select_all:SELECT', 'scores_insert_own:INSERT', 'scores_select_all:SELECT']
     from pg_policies where schemaname = 'public' and tablename in ('games', 'scores'))
  union all
  select 5, 'insert de scores: solo authenticated y con user_id propio',
    exists (select 1 from pg_policies
     where schemaname = 'public' and tablename = 'scores' and policyname = 'scores_insert_own'
       and roles = array['authenticated']::name[]
       and with_check ~ '^\(user_id = \( SELECT auth\.uid\(\) AS uid\)\)$')
  union all
  select 6, 'permisos: anon solo lee',
    has_table_privilege('anon', 'public.scores', 'select')
    and has_table_privilege('anon', 'public.games', 'select')
    and not has_table_privilege('anon', 'public.scores', 'insert,update,delete,truncate')
    and not has_table_privilege('anon', 'public.games', 'insert,update,delete,truncate')
  union all
  select 7, 'permisos: authenticated lee e inserta scores, nada más',
    has_table_privilege('authenticated', 'public.scores', 'select')
    and has_table_privilege('authenticated', 'public.scores', 'insert')
    and has_table_privilege('authenticated', 'public.games', 'select')
    and not has_table_privilege('authenticated', 'public.scores', 'update,delete,truncate')
    and not has_table_privilege('authenticated', 'public.games', 'insert,update,delete,truncate')
  union all
  select 8, 'índice idx_scores_user_id', to_regclass('public.idx_scores_user_id') is not null
  union all
  select 9, 'FK scores.user_id -> auth.users ON DELETE SET NULL',
    exists (select 1 from pg_constraint
     where conrelid = 'public.scores'::regclass and contype = 'f'
       and confrelid = 'auth.users'::regclass and confdeltype = 'n')
  union all
  select 10, 'trigger ensure_rls activo',
    exists (select 1 from pg_event_trigger where evtname = 'ensure_rls' and evtenabled <> 'D')
  union all
  select 11, 'rls_auto_enable no ejecutable por anon/authenticated',
    not has_function_privilege('anon', 'public.rls_auto_enable()', 'execute')
    and not has_function_privilege('authenticated', 'public.rls_auto_enable()', 'execute')
)
select n, comprobacion, case when ok then 'OK' else 'FAIL' end as resultado
from checks order by n;
