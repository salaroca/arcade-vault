# SPEC 16 — Endurecimiento de autenticación (reset, callback, scores server-side, atributos de formulario)

> **Estado:** Implementado
> **Depende de:** SPEC 14 (auth-supabase), SPEC 15 (security-hardening)
> **Fecha:** 2026-12-24
> **Objetivo (una frase):** Cerrar los huecos de seguridad de auth que quedaron tras SPEC 15 — validar la contraseña en el reset, no filtrar errores internos de Supabase en el callback, derivar el `user_id` del score en servidor y endurecer los atributos HTML de los formularios.

---

## Contexto

La revisión de seguridad del código de auth detectó cuatro puntos no cubiertos por SPEC 15:

- `app/auth/reset/page.tsx` llama a `updateUser({ password })` **sin validar** la fuerza de la contraseña; asimétrico con el registro, que sí aplica `PASSWORD_RE`.
- `app/auth/callback/route.ts` refleja `error.message` crudo de Supabase en `?error=`, exponiendo mensajes internos en la URL.
- `lib/supabase/scores.ts` → `saveScore` recibe `user_id` del cliente; la RLS de SPEC 15 (`user_id = auth.uid()`) lo tapa, pero el cliente sigue siendo la fuente del dato.
- Los inputs de `AuthForm.tsx` y `reset/page.tsx` carecen de `required` y `autoComplete`.

---

## Alcance

**Dentro:**

- **Validación de contraseña en reset:** reutilizar `PASSWORD_RE` (SPEC 15) en `app/auth/reset/page.tsx`; si la nueva contraseña no cumple, mostrar error visible y **no** llamar a `updateUser`. Un único campo (sin "repetir").
- **Callback sin fuga de error:** `app/auth/callback/route.ts` deja de reflejar `error.message`; redirige con un **código genérico** (`?error=auth_callback_failed` en fallo de intercambio, `?error=missing_code` si no llega `code`). `app/auth/page.tsx` traduce ese código a un texto fijo en español.
- **`user_id` derivado en servidor:** nueva Server Action en `lib/supabase/scores-actions.ts` (`"use server"`) que hace `getUser()` en servidor y ejecuta el `insert` con el `user_id` de la sesión, nunca con uno recibido del cliente. `GamePlayer.tsx` y `app/games/frogger/play/page.tsx` la invocan en lugar de `saveScore` del cliente.
- **Atributos HTML:** añadir `required` y `autoComplete` apropiados a los inputs de `AuthForm.tsx` (email → `email`, contraseña login → `current-password`, contraseña registro → `new-password`) y de `reset/page.tsx` (`new-password`).

**Fuera (specs futuros):**

- Campo "repetir contraseña" en el reset (descartado en la fase de preguntas).
- Rate limiting, captcha, 2FA (ya fuera en SPEC 14/15).
- Validación regex en el **login** (SPEC 15 lo descartó; las credenciales legacy no deben bloquearse).
- CSP/HSTS/Permissions-Policy (SPEC 15).
- Cambiar la RLS existente o las políticas de Auth del dashboard.

---

## Modelo de datos

No se crean tablas ni columnas nuevas. La RLS de SPEC 15 (`scores_insert_own` con `with check (user_id = auth.uid())`) sigue siendo la última línea de defensa; esta spec solo cambia **dónde** se decide el `user_id`.

Nueva Server Action en `lib/supabase/scores-actions.ts`:

```ts
"use server";
// Deriva user_id de la sesión; nunca lo recibe del cliente.
export async function saveScoreAction(game: string, score: number): Promise<{ ok: boolean }>;
```

- Dentro: `const supabase = await createServerClient()` → `supabase.auth.getUser()`.
- Sin usuario → no inserta, devuelve `{ ok: false }` (guardar exige sesión, igual que SPEC 15).
- Con usuario → `player_name` = `username` del metadata (o derivado), `user_id` = `user.id` de la sesión.
- El cliente **ya no envía** `user_id` ni `player_name`; solo `game` y `score`.

`lib/supabase/scores.ts` → `saveScore` (insert desde browser) se **elimina**: ya nadie la usa tras cablear la Server Action, y dejarla invitaría a reabrir el hueco.

`PASSWORD_RE` se extrae a un módulo común y se importa desde `AuthForm.tsx` y `reset/page.tsx` (fin de la duplicación):

```ts
// lib/auth/password.ts
// ≥8 chars, con minúscula, mayúscula, dígito y símbolo (no alfanumérico)
export const PASSWORD_RE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
```

Códigos de error del callback (contrato con `/auth`):

```
auth_callback_failed  → "No se pudo completar el acceso. Inténtalo de nuevo."
missing_code          → "El enlace de confirmación no es válido o ha caducado."
```

Conventions:

- El texto legible de los errores vive en `/auth`, en español; la URL solo transporta el código.
- Un código desconocido en `/auth` cae a un mensaje genérico.

---

## Plan de implementación

1. **Extraer `PASSWORD_RE` a `lib/auth/password.ts`.** Crear el módulo con la regex exportada y un breve comentario. Cambiar `AuthForm.tsx` para importarla en vez de definirla local. Verificar: `tsc --noEmit` limpio; el registro sigue validando igual que antes.

2. **Validación en el reset (`app/auth/reset/page.tsx`).** Importar `PASSWORD_RE`; en el submit, si `!PASSWORD_RE.test(pass)`, fijar error ("La contraseña debe tener mín. 8 caracteres e incluir mayúscula, minúscula, número y símbolo") y **no** llamar a `updateUser`. Verificar: contraseña débil muestra error y no cambia nada; válida completa el reset y redirige a `/auth`.

3. **Callback sin fuga (`app/auth/callback/route.ts`).** Sustituir los `encodeURIComponent(error.message)` por códigos fijos: fallo de `exchangeCodeForSession` → `?error=auth_callback_failed`; sin `code` → `?error=missing_code`. Verificar: un callback fallido lleva a `/auth?error=auth_callback_failed`, sin texto interno de Supabase en la URL.

4. **Traducción de códigos en `/auth`.** En `app/auth/page.tsx` (o `AuthForm.tsx`, donde se lea el query), mapear `auth_callback_failed` y `missing_code` a sus textos fijos en español; cualquier otro código → mensaje genérico. Verificar: la pantalla muestra el texto español correcto por código.

5. **Server Action `saveScoreAction` (`lib/supabase/scores-actions.ts`).** Crear el archivo `"use server"` con `saveScoreAction(game, score)`: `createServerClient()` → `getUser()`; sin usuario devuelve `{ ok: false }`; con usuario inserta `{ game, score, player_name: <username>, user_id: user.id }`. Verificar: invocada con sesión inserta la fila con el `user_id` correcto; sin sesión no inserta.

6. **Cablear `GamePlayer.tsx` a la Server Action.** Reemplazar la llamada a `saveScore` del cliente por `saveScoreAction(game, score)` en el modal de game-over (asteroides/tetris/arkanoid/serpentina). El cliente ya no pasa `user_id` ni `player_name`. Verificar: logueado, el score aparece en el leaderboard con su username y `user_id`; invitado, el flujo de SPEC 15 (mensaje de login) intacto.

7. **Cablear Frogger (`app/games/frogger/play/page.tsx`).** Mismo reemplazo que el paso 6. Verificar: idéntico comportamiento en Frogger.

8. **Retirar `saveScore` del cliente (`lib/supabase/scores.ts`).** Eliminar la función y el `user_id` de su firma (ya nadie la usa). Verificar: `tsc --noEmit` y `npm run lint` sin referencias colgando.

9. **Atributos HTML en formularios.** En `AuthForm.tsx`: email `required autoComplete="email"`, contraseña login `autoComplete="current-password"`, contraseña registro `autoComplete="new-password"`, todos `required`. En `reset/page.tsx`: contraseña `required autoComplete="new-password"`. Verificar: el formulario no envía con campos vacíos; el gestor de contraseñas del navegador sugiere correctamente.

10. **Smoke test integral.** `tsc --noEmit` y `npm run lint` limpios; recorrer reset (contraseña débil y válida) → callback fallido → login → jugar → guardar logueado → intentar como invitado → leaderboard. Verificar: sin regresiones ni errores de consola; el `user_id` guardado coincide con la sesión.

---

## Criterios de aceptación

- [ ] `lib/auth/password.ts` exporta `PASSWORD_RE`; `AuthForm.tsx` y `reset/page.tsx` la importan (no hay regex duplicada).
- [ ] En el reset, una contraseña que no cumple `PASSWORD_RE` muestra error visible y **no** llama a `updateUser`.
- [ ] En el reset, una contraseña válida cambia la contraseña y redirige a `/auth`.
- [ ] El callback nunca refleja `error.message` de Supabase en la URL; usa `auth_callback_failed` o `missing_code`.
- [ ] `/auth` traduce cada código a su texto fijo en español; un código desconocido muestra el mensaje genérico.
- [ ] `lib/supabase/scores-actions.ts` existe con `"use server"` y `saveScoreAction(game, score)`.
- [ ] `saveScoreAction` deriva `user_id` de `getUser()` en servidor; sin sesión devuelve `{ ok: false }` y no inserta.
- [ ] Un score guardado logueado tiene `user_id = auth.users.id` de la sesión, no uno enviado por el cliente.
- [ ] `GamePlayer.tsx` y `app/games/frogger/play/page.tsx` invocan `saveScoreAction` y ya no pasan `user_id` ni `player_name`.
- [ ] `saveScore` del cliente (`lib/supabase/scores.ts`) ya no existe y no quedan referencias.
- [ ] Los inputs de `AuthForm.tsx` y `reset/page.tsx` tienen `required` y el `autoComplete` correcto (`email`, `current-password`, `new-password`).
- [ ] El flujo de invitado de SPEC 15 (mensaje "Inicia sesión para guardar") sigue intacto.
- [ ] `tsc --noEmit` y `npm run lint` sin errores nuevos; `next dev` sin errores de consola.

---

## Decisiones tomadas y descartadas

- **Sí: `user_id` derivado en servidor vía Server Action.** La RLS ya rechaza suplantación, pero que el cliente deje de ser la fuente del `user_id` es defensa en profundidad y elimina el `player_name` manipulable. **Consecuencia aceptada:** el guardado de score pasa a depender de la sesión SSR.
- **No: Route Handler POST (`app/api/scores`).** Funciona igual pero con más boilerplate (fetch manual, parseo); la Server Action es el patrón recomendado en Next 16 y mantiene las cookies de sesión sin esfuerzo.
- **No: mantener el insert en el cliente ignorando `user_id`.** Dependería de un `default auth.uid()` en la columna y deja `player_name` en manos del cliente; descartado por ser media solución.
- **Sí: eliminar `saveScore` del cliente.** Dejarlo sin usar invita a reutilizarlo por error reabriendo el hueco; se retira del todo.
- **Sí: validación de contraseña en el reset reutilizando `PASSWORD_RE`.** Cierra la asimetría con el registro; mismo criterio, mismo mensaje.
- **Sí: `PASSWORD_RE` en módulo común `lib/auth/password.ts`.** Una sola fuente de verdad; evita que registro y reset diverjan.
- **No: campo "repetir contraseña" en el reset.** Coherente con el registro actual, que tampoco lo pide; se descartó en la fase de preguntas.
- **Sí: códigos de error genéricos en el callback.** No exponer mensajes internos de Supabase en la URL; el texto legible vive en `/auth`, en español y controlado por nosotros.
- **No: reflejar el texto español directamente en el query.** Simple, pero mete texto largo en la URL y mezcla presentación con transporte; el código es más limpio.
- **Sí: `autoComplete` explícito por campo.** `current-password` vs `new-password` guía al gestor de contraseñas y es buena práctica de accesibilidad/seguridad.

---

## Riesgos identificados

| Riesgo                                                                                                           | Mitigación                                                                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| La Server Action no recibe las cookies de sesión y `getUser()` devuelve `null` para un usuario logueado.         | `createServerClient()` de `lib/supabase/server.ts` ya puentea cookies vía `next/headers`; el smoke test del paso 10 verifica que el `user_id` guardado coincide con la sesión. |
| Al retirar `saveScore` del cliente queda una referencia colgando en algún juego.                                 | Paso 8 con `tsc --noEmit` + `npm run lint`; criterio de aceptación "no quedan referencias".                                                                                    |
| El modal de game-over llamaba a `saveScore` de forma síncrona; la Server Action introduce latencia/estado async. | `saveScoreAction` devuelve `{ ok }`; el modal muestra el estado como ya hace SPEC 15, sin bloquear el juego.                                                                   |
| `player_name` derivado en servidor difiere del que mostraba el cliente (username vs derivado).                   | La Action usa el mismo `username` del metadata que SPEC 14/15; si falta, mismo derivado que la UI.                                                                             |
| Un código de error nuevo del callback no tiene traducción en `/auth`.                                            | `/auth` cae a un mensaje genérico para códigos desconocidos (criterio de aceptación).                                                                                          |

---

## Lo que **no** entra en este spec

- Campo "repetir contraseña" en el reset.
- Validación regex en el login.
- Rate limiting, captcha, 2FA.
- CSP, HSTS y Permissions-Policy.
- Cambios en la RLS de `scores` o en las políticas de Auth del dashboard.

Cada uno, si llega, en su propio spec.
