# SPEC 14 — Autenticación real con Supabase (registro, login, sesión)

**Estado:** Aprobado
**Depende de:** SPEC 04 (supabase-integration), SPEC 06 (leaderboard-supabase)
**Fecha:** 2026-12-10
**Objetivo (una frase):** Convertir el mock de `/auth` + `UserContext` en autenticación real con Supabase Auth (email+contraseña, Google y GitHub), con sesión SSR, confirmación por email y recuperación de contraseña, de modo que solo los usuarios autenticados puedan guardar puntuación y cada score quede ligado a su `auth.users.id`.

---

## Contexto

Hoy la autenticación es un **mock**:

- `app/auth/page.tsx` es solo UI: el submit llama a `login({ name })` con el texto del campo "Usuario", sin validar nada ni hablar con Supabase. Los botones Google/GitHub no hacen nada (`type="button"` vacíos).
- `app/context/UserContext.tsx` guarda un `{ name }` falso en `localStorage` (`av_user`); no hay sesión real, token ni usuario de Supabase.
- `app/components/Nav.tsx` ya consume `useUser()` (`user`, `signOut`) y muestra "Iniciar Sesión" / "`{name} ▾`".
- `app/juego/[id]/jugar/GamePlayer.tsx` ya lee `user` del contexto: inicializa el nombre del modal de game-over con `user ? user.name : "INVITADO"` y lo guarda vía `saveScore` de SPEC 06.

SPEC 04 dejó `@supabase/ssr` instalado y los helpers `lib/supabase/client.ts` y `lib/supabase/server.ts`, pero Auth nunca se cableó. Esta spec cablea Auth real **reutilizando la UI y la API pública `useUser()` existentes** para no tocar `Nav.tsx` ni la lógica de scores salvo lo imprescindible.

El proyecto corre **Next.js 16**, donde `middleware.ts` está **deprecado y renombrado a `proxy.ts`** (export `proxy`, misma funcionalidad). El refresco de sesión SSR de `@supabase/ssr` se implementa en `proxy.ts`, no en `middleware.ts`.

---

## Alcance

**Dentro:**

- Email + contraseña: registro (`signUp`) y login (`signInWithPassword`).
- OAuth con Google y GitHub (`signInWithOAuth`), con configuración de provider en el dashboard de Supabase.
- Confirmación de email obligatoria: ruta de callback que intercambia el `code` por sesión + pantalla "revisa tu correo".
- Recuperación de contraseña: "¿olvidaste tu contraseña?" (`resetPasswordForEmail`) + pantalla para fijar la nueva contraseña (`updateUser`).
- Nombre de jugador (`username`) guardado en `raw_user_meta_data` del usuario de Auth, elegido en el registro.
- **Login por email** (no por username): sin tabla no se puede resolver el email desde el username; el campo "Usuario" del login pasa a ser "Correo".
- Sesión SSR: `proxy.ts` que refresca cookies de sesión en cada request + helper de refresco en `lib/supabase/`.
- Reescritura de `UserContext` para respaldarse en la sesión real de Supabase (`getUser` + `onAuthStateChange`), **manteniendo la misma API `useUser()`** (`user`, `signOut` y un nuevo campo derivado).
- Columna `scores.user_id` (UUID, FK a `auth.users.id`): cada puntuación guardada queda ligada a la cuenta que la generó.
- **Guardar puntuación exige sesión.** El invitado puede jugar libremente, pero al terminar el modal muestra "Inicia sesión para guardar tu puntuación" en lugar del input; no se inserta nada en `scores`.
- En el modal de game-over con sesión: el nombre guardado en `scores` es el `username` del metadata (input **bloqueado**, solo lectura) y se envía además `user_id`.
- Modo invitado para **jugar** intacto; ninguna ruta queda bloqueada por falta de sesión.
- **Redirección de `/auth` con sesión activa:** si el usuario ya está logueado, `/auth` lo reenvía a `/biblioteca` **en servidor** (Server Component con `getUser()` + `redirect()`), sin flash del formulario. Es lo único que actúa según la sesión; no se bloquea ninguna otra ruta.

**Fuera (specs futuros):**

- Tabla `profiles` y unicidad de username garantizada (ahora va en `user_metadata`, sin unicidad).
- Row Level Security sobre `scores` u otras tablas.
- Edición de perfil (cambiar username/avatar/email) tras el registro.
- Bloqueo de rutas / páginas que exijan sesión.
- Vinculación de scores anónimos previos a una cuenta recién creada.
- Magic link / OTP, 2FA, otros providers OAuth.
- Rate limiting, captcha anti-bots.

---

## Modelo de datos

Se añade **una columna** a la tabla existente `scores` (SPEC 06), no tablas nuevas:

```sql
-- Liga cada puntuación a la cuenta que la generó.
alter table public.scores
  add column user_id uuid references auth.users (id) on delete set null;
```

- `user_id` es nullable para no romper las filas históricas anónimas ya existentes.
- A partir de esta spec toda inserción nueva lleva `user_id` (guardar exige sesión).

El `username` vive en el metadata del usuario de Supabase Auth:

```ts
// Al registrar con email+contraseña
supabase.auth.signUp({
  email,
  password,
  options: {
    data: { username }, // → raw_user_meta_data.username
    emailRedirectTo: `${origin}/auth/callback`,
  },
});
```

Forma del `user` que expone `UserContext` (derivado del `User` de Supabase, no un tipo nuevo persistido):

```ts
interface User {
  id: string; // auth.users.id
  email: string;
  name: string; // user_metadata.username || parte local del email, en MAYÚSCULAS, máx 10
}
```

Reglas:

- `name` es un **derivado** para la UI (HUD, Nav, modal), calculado al leer la sesión; no se persiste aparte.
- Al guardar score logueado: `scores.player_name = user.name` y `scores.user_id = user.id`.
- Clave de `localStorage` `av_user` del mock: se **elimina**; la sesión la gestiona Supabase vía cookies.
- `saveScore` de `lib/supabase/scores.ts` cambia de firma para aceptar `user_id` (ver plan).

Variables de entorno (ya existen `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` de SPEC 04). No se añaden nuevas claves de app; las credenciales de OAuth se configuran en el dashboard de Supabase, no en `.env`.

---

## Plan de implementación

1. **Dashboard Supabase.** Activar confirmación de email (Authentication → Providers → Email), y habilitar Google y GitHub con sus Client ID/Secret. Añadir `http://localhost:3000/auth/callback` y la URL de producción a las Redirect URLs. Verificar: los tres providers aparecen habilitados.

2. **Helper de refresco SSR** — Crear `lib/supabase/middleware.ts` (función `updateSession(request)`) que crea un server client con el puente de cookies request/response de `@supabase/ssr`, llama `supabase.auth.getUser()` y devuelve la `NextResponse` con cookies actualizadas. Verificar: `tsc --noEmit` limpio.

3. **`proxy.ts`** — Crear `proxy.ts` en la raíz (Next 16: NO `middleware.ts`). Exporta `proxy(request)` que delega en `updateSession`, con `config.matcher` que excluye assets estáticos (`_next/static`, `_next/image`, `favicon`, imágenes). Verificar: `next dev` arranca; las cookies `sb-*` se refrescan al navegar.

4. **Ruta de callback** — Crear `app/auth/callback/route.ts` (Route Handler `GET`) que lee `code` de la query, crea el server client (`lib/supabase/server.ts`) y llama `exchangeCodeForSession(code)`; redirige a `/biblioteca` en éxito o a `/auth?error=...` en fallo. Verificar: confirmar un email redirige logueado a `/biblioteca`.

5. **Reescritura de `UserContext`** — `app/context/UserContext.tsx`: en montaje `supabase.auth.getUser()` → mapea a `User` (con `name` derivado); suscribirse a `onAuthStateChange` para mantenerlo vivo; `signOut()` llama `supabase.auth.signOut()`. Quitar el uso de `localStorage`/`av_user` y el `login()` del mock. Mantener firma `useUser()` → `{ user, signOut }`. Verificar: Nav muestra el username real tras login y "Iniciar Sesión" tras signOut.

6. **Login email+contraseña** — En `app/auth/page.tsx`, tab "INICIAR SESIÓN": campo "Correo" (antes "Usuario") + contraseña; submit → `signInWithPassword`; en éxito `router.push("/biblioteca")`; en error, mensaje visible. Verificar: credenciales válidas entran; inválidas muestran error sin navegar.

7. **Registro email+contraseña** — Tab "CREAR CUENTA": campos usuario + correo + contraseña; submit → `signUp` con `data.username` y `emailRedirectTo`; en éxito mostrar pantalla/estado "revisa tu correo". Verificar: llega el email; hasta confirmar, el usuario no tiene sesión.

8. **Botones OAuth** — Google y GitHub → `signInWithOAuth({ provider, options: { redirectTo: origin + "/auth/callback" } })`. Verificar: cada botón abre el consentimiento del provider y vuelve logueado.

9. **Recuperación de contraseña** — Enlace "¿Olvidaste tu contraseña?" en el tab login → pide email → `resetPasswordForEmail(email, { redirectTo: origin + "/auth/reset" })`. Crear `app/auth/reset/page.tsx` que, con la sesión temporal del enlace, pide nueva contraseña y llama `updateUser({ password })`; en éxito redirige a `/auth`. Verificar: el flujo completo cambia la contraseña y permite login con la nueva.

10. **Invitado** — "JUGAR COMO INVITADO" llama `signOut()` y navega a `/biblioteca`. Verificar: sin sesión se puede jugar y guardar score con nombre libre.

11. **Scores con sesión** — En `GamePlayer.tsx` (y la ruta propia de Frogger `app/games/frogger/play`), si hay `user`, el input del modal se precarga con `user.name` y queda `readOnly`/bloqueado; `saveScore` usa ese nombre. Sin sesión, input editable como hoy. Verificar: logueado, el score aparece en el leaderboard con el username; invitado, con el nombre tecleado.

11b. **Redirección de `/auth` logueado** — `app/auth/page.tsx` pasa a Server Component: `getUser()` con el server client y `redirect("/biblioteca")` si hay sesión, antes de renderizar. El formulario se extrae a `app/auth/AuthForm.tsx` (Client Component). Verificar: estando logueado, abrir `/auth` reenvía al vault sin mostrar el formulario (sin flash).

12. **Smoke test integral** — `tsc --noEmit` y `next dev` limpios; recorrer registro→confirmación→login→jugar→guardar→signOut sin errores de consola. Verificar: sin regresiones en Nav, biblioteca, salón ni juegos.

---

## Criterios de aceptación

- [ ] Registro con email+contraseña crea el usuario con `user_metadata.username` y dispara email de confirmación.
- [ ] Hasta confirmar el email, el usuario no obtiene sesión; tras confirmar, el callback lo deja logueado en `/biblioteca`.
- [ ] Login con email+contraseña válidos inicia sesión; inválidos muestran error y no navegan.
- [ ] Los botones Google y GitHub completan OAuth y devuelven al usuario logueado.
- [ ] "¿Olvidaste tu contraseña?" envía el email y la pantalla `/auth/reset` fija una contraseña nueva usable.
- [ ] `proxy.ts` existe (no hay `middleware.ts`) y las cookies de sesión se refrescan al navegar; un Server Component ve la sesión.
- [ ] `UserContext` ya no usa `localStorage`/`av_user`; `user` proviene de la sesión de Supabase y `signOut()` cierra sesión real.
- [ ] `Nav.tsx` funciona sin cambios de API: muestra username logueado / "Iniciar Sesión" invitado.
- [ ] Con sesión, el modal de game-over bloquea el nombre al `username` y el score se guarda con él; sin sesión, nombre libre.
- [ ] "Jugar como invitado" mantiene el juego y el guardado anónimo operativos; ninguna ruta queda bloqueada por falta de sesión.
- [ ] Estando logueado, abrir `/auth` redirige a `/biblioteca` sin mostrar el formulario.
- [ ] `tsc --noEmit` y `npm run lint` sin errores nuevos; `next dev` sin errores de consola.

---

## Decisiones tomadas y descartadas

- **Sí: `username` en `user_metadata`.** Sin tabla nueva; suficiente para derivar el nombre de jugador. **Consecuencia aceptada:** sin unicidad y login obligatoriamente por email.
- **No: tabla `profiles`.** Más robusta (unicidad, login por username, RLS) pero fuera de alcance; queda para spec futuro.
- **Sí: confirmación de email.** Más realista; exige callback y pantalla intermedia.
- **Sí: `proxy.ts` (Next 16).** `middleware.ts` está deprecado/renombrado en esta versión; usar `proxy` evita el codemod y la deuda.
- **Sí: reusar UI y `useUser()`.** La página `/auth`, `Nav` y `GamePlayer` ya están cableados al contexto; solo cambia la implementación interna.
- **Sí: recuperación de contraseña dentro.** Flujo corto y esperado por el usuario; se incluye.
- **Sí: nombre bloqueado al `username` estando logueado.** Evita suplantación en el leaderboard; invitado conserva nombre libre.
- **No: bloquear rutas / quitar invitado.** La plataforma sigue siendo jugable sin cuenta; login opcional.
- **No: vincular scores anónimos previos a la cuenta.** Complejidad extra sin valor inmediato; spec futuro si se pide.

---

## Riesgos identificados

| Riesgo                                                                                        | Mitigación                                                                                       |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| OAuth sin Redirect URLs correctas falla silenciosamente.                                      | Paso 1 registra `*/auth/callback` local y prod antes de probar; error visible en `/auth?error=`. |
| `username` no único en `user_metadata` (dos jugadores con el mismo nombre en el leaderboard). | Aceptado como limitación; unicidad se resuelve con tabla `profiles` en spec futuro.              |
| Confusión `middleware.ts` vs `proxy.ts` por docs/entrenamiento antiguos.                      | Decisión explícita de usar `proxy.ts`; verificado en `node_modules/next/dist/docs`.              |
| Server Components con sesión desactualizada si falta el refresco.                             | `proxy.ts` + `updateSession` llaman `getUser()` en cada request no estático.                     |
| `onAuthStateChange` duplicando listeners en remounts del provider.                            | Suscribir en `useEffect` con cleanup que llama `subscription.unsubscribe()`.                     |

---

## Lo que **no** entra en este spec

- Tabla `profiles`, unicidad de username y RLS.
- Edición de perfil y cambio de email.
- Bloqueo de rutas / eliminación del modo invitado.
- Magic link/OTP, 2FA y otros providers.
- Migración de scores anónimos a cuentas.

Cada uno, si llega, en su propio spec.
