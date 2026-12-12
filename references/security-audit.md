# Auditoría de seguridad — Arcade Vault

**Fecha:** 2026-12-12 (Fase 2 de BD completada vía MCP)
**Specs de referencia:** SPEC 14 (auth-supabase), SPEC 15 (security-hardening)
**Modo:** solo lectura. No se modificó código, SQL, config ni specs.
**Auditor:** agente `security-auditor`
**Informe previo:** auditoría 2026-12-12 (Fase 1 de código completa; Fase 2 de BD en ⚪).

Severidades: 🔴 Crítico · 🟠 Alto · 🟡 Medio · 🟢 OK · ⚪ No verificado.

---

## Hallazgos

### Código del repo (Fase 1 — verificado)

| Área                                  | Esperado (spec)                                                                                                             | Encontrado                                                                                                                                                                                                          | Severidad                  | Acción recomendada                                                                                                                                                                        |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Protección de rutas — archivo         | `proxy.ts` en raíz (Next 16), NO `middleware.ts`                                                                            | `proxy.ts` existe en raíz, delega en `updateSession`; no hay `middleware.ts`                                                                                                                                        | 🟢 OK                      | —                                                                                                                                                                                         |
| Protección de rutas — getUser         | `updateSession` llama `supabase.auth.getUser()` sin lógica intermedia                                                       | `lib/supabase/middleware.ts:29` llama `getUser()` tras crear el client, sin código entre medias                                                                                                                     | 🟢 OK                      | —                                                                                                                                                                                         |
| Protección de rutas — cobertura       | Protege `/biblioteca`, `/salon`, detalle `/juego/[id]`; excluye `/juego/[id]/jugar` y `/games/*/play`; sin sesión → `/auth` | `isProtectedRoute` cubre `/biblioteca`, `/salon` y `^/juego/[^/]+$` (detalle, no `/jugar`); redirige a `/auth`                                                                                                      | 🟢 OK                      | —                                                                                                                                                                                         |
| Protección de rutas — matcher         | `config.matcher` no bloquea assets estáticos                                                                                | Matcher excluye `_next/static`, `_next/image`, `favicon.ico` e imágenes                                                                                                                                             | 🟢 OK                      | —                                                                                                                                                                                         |
| Headers de seguridad                  | `headers()` sobre `/(.*)` con nosniff + DENY + strict-origin-when-cross-origin                                              | `next.config.ts:17` aplica los 3 headers exactos sobre `source: "/(.*)"`                                                                                                                                            | 🟢 OK                      | —                                                                                                                                                                                         |
| Validación de contraseña              | `PASSWORD_RE` en registro; no `signUp` si falla; login solo exige campo no vacío                                            | `AuthForm.tsx:8` define la regex exacta del spec; se valida en tab `up` y aborta antes de `signUp`; tab `in` solo comprueba `!pass`                                                                                 | 🟢 OK                      | —                                                                                                                                                                                         |
| Guardado solo con sesión — GamePlayer | Sin `user`: ocultar input+botón, mostrar "Inicia sesión para guardar…"                                                      | `GamePlayer.tsx:461-467` muestra bloque `login-to-save` cuando no hay `user`; con `user` input `readOnly`                                                                                                           | 🟢 OK                      | —                                                                                                                                                                                         |
| Guardado solo con sesión — Frogger    | Mismo patrón en ruta propia de Frogger                                                                                      | `app/games/frogger/play/page.tsx:262-268` idéntico comportamiento                                                                                                                                                   | 🟢 OK                      | —                                                                                                                                                                                         |
| saveScore                             | Solo se invoca con sesión y envía `user_id`                                                                                 | `lib/supabase/scores.ts` acepta `userId` y lo inserta; UI solo lo llama con `user`. Nota: la firma mantiene `userId` opcional nullable (fallback a `null`); la garantía real recae en la UI + RLS, no en la función | 🟡 Medio → agravado por BD | Esperaba `scores_insert_own` como última línea, pero **esa política no existe** (ver Fase 2 🔴). Sin red server-side: `saveScore` permite `user_id=null` y RLS abierta a `anon` lo acepta |
| Clientes Supabase                     | `@supabase/ssr`, solo claves públicas, sin service-role en cliente                                                          | `client.ts` y `server.ts` usan `@supabase/ssr` con `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`                                                                                              | 🟢 OK                      | —                                                                                                                                                                                         |
| Anti-patrones                         | Sin service-role key, sin secretos hardcodeados, sin `dangerouslySetInnerHTML`/`eval(`                                      | Grep sin hallazgos en código de app. Únicas coincidencias: `secrets.CLAUDE_CODE_OAUTH_TOKEN` en workflows de `references/started-games/03-tetris/.github/` (referencia a GitHub Secrets, no secreto expuesto)       | 🟢 OK                      | Ninguna. Esos workflows son material de referencia aislado, no parte del build                                                                                                            |

### Estado real en Supabase (Fase 2 — VERIFICADO vía MCP)

Consultas ejecutadas en solo lectura contra la BD de producción (`pg_class`, `pg_policies`,
`get_advisors`). **La realidad difiere de lo specado en el punto más crítico: no existe
`scores_insert_own`; en su lugar hay `scores_insert_anon` que permite INSERT sin restricción a
`anon` y `authenticated`.**

| Área                                 | Esperado (spec)                                                               | Encontrado                                                                                                                                                                             | Severidad  | Acción recomendada                                                                                                                     |
| ------------------------------------ | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| RLS habilitado en `public.scores`    | RLS enabled (`relrowsecurity = true`)                                         | `relrowsecurity = true` (force = false)                                                                                                                                                | 🟢 OK      | —                                                                                                                                      |
| Política SELECT                      | SELECT a `anon, authenticated` con `using (true)`                             | `scores_select_all`: SELECT, `{anon,authenticated}`, `qual = true`. Nombre distinto, comportamiento OK                                                                                 | 🟢 OK      | —                                                                                                                                      |
| Política INSERT (anti-suplantación)  | `scores_insert_own`: INSERT a `authenticated`, `check (user_id = auth.uid())` | **`scores_insert_anon`: INSERT a `{anon,authenticated}`, `with_check = true`.** No valida `user_id`; cualquier anónimo puede insertar scores/nombres arbitrarios vía `/rest/v1/scores` | 🔴 Crítico | Reemplazar por política que exija sesión y `with_check (user_id = auth.uid())`. Quitar `anon` del rol de INSERT. Ver SPEC 14/15        |
| Sin políticas UPDATE/DELETE          | No existen (denegado por defecto)                                             | Confirmado: no hay policies `UPDATE` ni `DELETE`                                                                                                                                       | 🟢 OK      | —                                                                                                                                      |
| Advisor — función `rls_auto_enable`  | Sin funciones `SECURITY DEFINER` expuestas al público                         | `public.rls_auto_enable()` es `SECURITY DEFINER` y ejecutable por `anon` y `authenticated` vía `/rest/v1/rpc/rls_auto_enable` (WARN ×2)                                                | 🟡 Medio   | `revoke execute on function public.rls_auto_enable() from anon, authenticated` o cambiar a `SECURITY INVOKER` / sacarla del schema API |
| Advisor — leaked password protection | Habilitada (SPEC 15 paso 6-7)                                                 | **Deshabilitada** (no se contrasta contra HaveIBeenPwned)                                                                                                                              | 🟡 Medio   | Activar en Authentication → Settings                                                                                                   |

---

## Pasos manuales de dashboard pendientes

El checklist y SPEC 15 (paso 6-7) exigen estos ajustes de dashboard. Estado tras la pasada MCP:

- **Longitud mínima de contraseña = 8** (Authentication → Settings). ⚪ No verificado (el advisor no
  expone este valor; comprobar en dashboard).
- **Leaked password protection** (protección de contraseñas filtradas). 🟡 **Deshabilitada**
  (confirmado por `get_advisors`). Activar en Authentication → Settings.
- **Límite de rate de signup por IP** (anti-bot). ⚪ No verificado (no cubierto por el advisor).
- **Panel de advisors/warnings** de Supabase: además de lo anterior, el advisor de seguridad reporta
  la función `rls_auto_enable` (`SECURITY DEFINER` ejecutable por `anon`/`authenticated`) — ver tabla
  Fase 2. El resto del advisor de RLS en `scores` está limpio (RLS habilitado).

Nota: la regex de contraseña en cliente (`AuthForm.tsx`) es UX, no la última línea de defensa
(SPEC 15 lo documenta). La política de longitud mínima del dashboard es la que realmente aplica en
servidor; mientras no se confirme, un cliente que salte la UI podría registrar con contraseña débil.

---

## Deltas respecto a la auditoría previa (2026-12-12, Fase 1)

- Fase 1 (código) sin cambios: sigue 🟢 en todos los puntos auditables y 🟡 Medio en `saveScore`.
- Fase 2 (BD): **completada vía MCP**. Los ⚪ se resuelven:
  - RLS habilitado, SELECT público y ausencia de UPDATE/DELETE → 🟢 OK confirmado.
  - La política INSERT specada (`scores_insert_own`) **no existe**; en su lugar hay
    `scores_insert_anon` con `with_check = true` abierta a `anon` → nuevo hallazgo 🔴 **Crítico**.
  - Dos advisors 🟡 Medio nuevos: función `rls_auto_enable` `SECURITY DEFINER` pública y leaked
    password protection deshabilitada.
- El hallazgo 🟡 Medio de `saveScore` se **agrava**: al no existir `scores_insert_own`, no hay
  ninguna salvaguarda server-side; el `user_id` nullable + RLS abierta hacen el leaderboard
  totalmente falsificable sin sesión.

---

## Resumen

El código del repo cumple SPEC 14/15 en todos los puntos auditables (🟢), con el hallazgo 🟡 Medio
de `saveScore` (`user_id` nullable, sin garantía propia de `user_id = auth.uid()`). La Fase 2 de BD,
ya verificada vía MCP, revela la divergencia grave respecto a lo specado:

- 🔴 **Crítico:** la tabla `public.scores` tiene RLS activo pero su política de INSERT es
  `scores_insert_anon` con `with_check = true` y rol `anon` — **no** la `scores_insert_own`
  (`user_id = auth.uid()`) que exigen SPEC 14/15. Cualquier usuario anónimo puede insertar scores y
  nombres arbitrarios vía `/rest/v1/scores`: el leaderboard es falsificable y el hallazgo Medio de
  `saveScore` queda sin red de seguridad server-side.
- 🟡 **Medio:** `public.rls_auto_enable()` es `SECURITY DEFINER` ejecutable por `anon`/`authenticated`
  por RPC; y la protección de contraseñas filtradas está deshabilitada.
- 🟢 **OK:** RLS habilitado, SELECT público (`scores_select_all`, equivalente al `scores_select_public`
  specado) y ausencia de políticas UPDATE/DELETE.

**Prioridad 1:** reemplazar `scores_insert_anon` por una política que exija sesión y
`with_check (user_id = auth.uid())`, quitando `anon` del INSERT. **Prioridad 2:** revocar EXECUTE de
`rls_auto_enable` a los roles públicos y activar leaked-password protection. Pendiente de dashboard:
min password = 8 y rate-limit de signup por IP (no cubiertos por el advisor).
