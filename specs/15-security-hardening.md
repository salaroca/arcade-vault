# SPEC 15 — Endurecimiento de seguridad (RLS, políticas de Auth, validación de contraseña, headers)

> **Estado:** Implementado
> **Depende de:** SPEC 04 (supabase-integration), SPEC 06 (leaderboard-supabase), SPEC 14 (auth-supabase)
> **Fecha:** 2026-12-11
> **Objetivo (una frase):** Endurecer la seguridad de la plataforma: RLS en `scores`, políticas de Auth, validación de contraseña y headers en Next.js.

---

## Contexto

El checklist `references/security-checklist.md` recoge medidas pendientes tras SPEC 14, que dejó Auth real pero **RLS explícitamente fuera de alcance**.

Estado actual relevante:

- `scores` es la única tabla en Supabase (el catálogo de juegos vive en `app/data/games.ts`, no en BD). Hoy `scores` **no tiene RLS**: cualquiera con la clave pública puede leer, insertar, actualizar o borrar.
- `lib/supabase/scores.ts` → `saveScore` inserta con `user_id` nullable; hoy el invitado guarda score anónimo (`user_id = null`).
- `GamePlayer.tsx:230-237` y `app/games/frogger/play/page.tsx:105-108` muestran input de nombre + botón "Guardar" también sin sesión.
- `app/auth/AuthForm.tsx` (SPEC 14) no valida la contraseña en cliente antes de llamar a `signUp`/`signInWithPassword`.
- `next.config.ts` no define `headers()`.
- Las políticas de contraseña, protección de contraseñas filtradas y rate de signup son ajustes del **dashboard de Supabase**, no código.

Activar RLS con **INSERT solo autenticado** invalida el guardado anónimo de SPEC 14; este spec lo cierra conscientemente (guardar exige sesión).

---

## Alcance

**Dentro:**

- **RLS en `scores`:** habilitar Row Level Security y definir políticas:
  - `SELECT` público (anon + authenticated) → el leaderboard y el Salón siguen funcionando.
  - `INSERT` solo `authenticated`, con `CHECK (user_id = auth.uid())` → cada fila queda ligada a quien la inserta; nadie inserta en nombre de otro.
  - Sin políticas de `UPDATE` ni `DELETE` → nadie modifica ni borra scores desde el cliente.
- **Cerrar guardado anónimo:** en el modal de game-over de `GamePlayer.tsx` y `frogger/play/page.tsx`, sin sesión se oculta input+botón y se muestra "Inicia sesión para guardar tu puntuación"; con sesión, igual que hoy (nombre bloqueado al `username` + `user_id`).
- **Validación de contraseña en registro:** regex en cliente en `AuthForm.tsx` (tab CREAR CUENTA) que exige ≥8 caracteres con minúscula, mayúscula, dígito y símbolo (no alfanumérico); si no cumple, mensaje de error visible y **no** se llama a `signUp`. El login solo comprueba campo no vacío.
- **Protección de rutas en `proxy.ts`** (Next 16, no `middleware.ts`; reutiliza el `updateSession`/matcher de SPEC 14): sin sesión, `/biblioteca`, `/salon` y `/juego/[id]` (detalle) redirigen a `/auth`. Se **excluyen** las rutas de jugar (`/juego/[id]/jugar`, `/games/*/play`) para preservar el modo invitado de SPEC 14.
- **Políticas de Auth en el dashboard de Supabase** (pasos manuales documentados): longitud mínima de contraseña = 8, protección de contraseñas filtradas (leaked password protection), y límite de rate de signup por IP.
- **Headers de seguridad en `next.config.ts`:** `headers()` que aplica a `/(.*)` los tres del checklist: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`.
- **Revisión del panel de warnings de Supabase** como paso manual documentado (resolver los conocidos que apliquen).

**Fuera (specs futuros):**

- RLS en otras tablas (no existen aún; `games` vive en código).
- Validación regex en login o en recuperación/reset de contraseña.
- CSP, HSTS y Permissions-Policy (solo los 3 headers del checklist).
- Captcha / CAPTCHA visual, 2FA, rate limiting a nivel de aplicación.
- Validación de contraseña en servidor (Supabase ya rechaza según su política).
- Migrar o reatribuir scores anónimos históricos a cuentas.

---

## Modelo de datos

No se crean tablas ni columnas nuevas. Se añaden **políticas RLS** sobre la tabla existente `scores` (SPEC 06 + `user_id` de SPEC 14) y se formaliza la **regex** de contraseña.

RLS sobre `scores`:

```sql
alter table public.scores enable row level security;

-- Lectura pública (leaderboard + Salón)
create policy "scores_select_public"
  on public.scores for select
  to anon, authenticated
  using (true);

-- Inserción solo autenticado y ligada a la propia cuenta
create policy "scores_insert_own"
  on public.scores for insert
  to authenticated
  with check (user_id = auth.uid());

-- Sin políticas de UPDATE/DELETE: quedan denegadas por defecto.
```

Regex de contraseña (cliente, tab registro):

```ts
// ≥8 chars, con minúscula, mayúscula, dígito y símbolo (no alfanumérico)
const PASSWORD_RE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
```

Protección de rutas (sin estructura nueva): se evalúa en `proxy.ts` leyendo la sesión de `supabase.auth.getUser()`; sin usuario → `NextResponse.redirect(new URL("/auth", request.url))`. El matcher protege `/biblioteca`, `/salon`, `/juego/:id` y excluye `/juego/:id/jugar`.

Conventions:

- `auth.uid()` lo provee Supabase Auth; coincide con `user.id` que expone `UserContext`.
- Las filas históricas con `user_id = null` siguen siendo legibles (SELECT público); no se tocan.

---

## Plan de implementación

1. **RLS en `scores` (dashboard/SQL).** Ejecutar el bloque SQL del modelo de datos en el SQL Editor de Supabase: `enable row level security` + políticas `scores_select_public` y `scores_insert_own`. Verificar: el leaderboard y el Salón siguen cargando scores (SELECT anónimo OK); un INSERT desde SQL anónimo o sin `user_id = auth.uid()` es rechazado.

2. **Cerrar guardado anónimo en `GamePlayer.tsx`.** En el modal de game-over (`:453` zona input/botón), si no hay `user`: ocultar input y botón "Guardar" y mostrar el mensaje "Inicia sesión para guardar tu puntuación" (con enlace a `/auth`). Con `user`: comportamiento actual intacto. Verificar: invitado ve el mensaje, no hay intento de insert; logueado guarda normal.

3. **Cerrar guardado anónimo en Frogger.** Mismo cambio en `app/games/frogger/play/page.tsx` (`:254`). Verificar: idéntico comportamiento que paso 2 en Frogger.

4. **Validación de contraseña en registro (`AuthForm.tsx`).** Definir `PASSWORD_RE`; en el submit del tab CREAR CUENTA, si la contraseña no cumple, fijar estado de error con mensaje claro ("La contraseña debe tener mín. 8 caracteres e incluir mayúscula, minúscula, número y símbolo") y **no** llamar a `signUp`. Login sin cambios salvo comprobar campo no vacío. Verificar: contraseña débil muestra error y no navega; contraseña válida registra.

5. **Headers de seguridad (`next.config.ts`).** Añadir `headers: async () => [...]` que aplica los 3 headers del checklist a `source: "/(.*)"`. Verificar: `curl -I http://localhost:3000` (o DevTools → Network) muestra los 3 headers en la respuesta.

6. **Políticas de Auth (dashboard Supabase, manual).** Authentication → Policies/Settings: fijar longitud mínima de contraseña = 8; activar leaked password protection; configurar límite de rate de signup por IP. Verificar: cada opción queda activada en el dashboard.

7. **Revisión del panel de warnings (dashboard Supabase, manual).** Advisors/Warnings: revisar y resolver los warnings conocidos que apliquen (RLS, OTP expiry, etc.). Verificar: el advisor de RLS en `scores` pasa a verde; no quedan warnings críticos sin decisión.

8. **Protección de rutas Proxy Next.js.

9. **Smoke test integral.** `tsc --noEmit` y `npm run lint` limpios; recorrer registro (con contraseña válida e inválida)→login→jugar→guardar logueado→intentar guardar como invitado→leaderboard→rutas protegidas sin sesión. Verificar: sin regresiones ni errores de consola; headers presentes.

---

## Criterios de aceptación

- [ ] `scores` tiene RLS habilitado; el advisor de RLS de Supabase está en verde.
- [ ] El leaderboard y el Salón siguen mostrando scores (SELECT anónimo funciona).
- [ ] Un INSERT en `scores` sin sesión es rechazado por la política.
- [ ] Un INSERT autenticado con `user_id` distinto de `auth.uid()` es rechazado.
- [ ] No existen políticas de UPDATE ni DELETE sobre `scores`.
- [ ] Sin sesión, el modal de game-over (asteroides/tetris/arkanoid/serpentina y Frogger) muestra "Inicia sesión para guardar tu puntuación" y no intenta insertar.
- [ ] Con sesión, el score se guarda con `username` y `user_id` como hoy.
- [ ] En registro, una contraseña que no cumple la regex muestra mensaje de error y no llama a `signUp`.
- [ ] En registro, una contraseña válida (≥8, mayúscula, minúscula, dígito, símbolo) completa el alta.
- [ ] La respuesta HTTP incluye `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` y `Referrer-Policy: strict-origin-when-cross-origin`.
- [ ] En el dashboard: longitud mínima = 8, leaked password protection activada y límite de rate de signup configurado.
- [ ] Sin sesión, `/biblioteca`, `/salon` y `/juego/[id]` (detalle) redirigen a `/auth`.
- [ ] Sin sesión, `/juego/[id]/jugar` y `/games/*/play` siguen accesibles (modo invitado).
- [ ] Con sesión, todas las rutas anteriores cargan normalmente.
- [ ] `tsc --noEmit` y `npm run lint` sin errores nuevos; `next dev` sin errores de consola.

---

## Decisiones tomadas y descartadas

- **Sí: INSERT solo `authenticated` con `CHECK (user_id = auth.uid())`.** Liga cada score a su cuenta y evita suplantación en el leaderboard. **Consecuencia aceptada:** se elimina el guardado anónimo de SPEC 14.
- **No: INSERT público (anon permitido).** Mantendría el invitado pero deja la tabla abierta a inserts no verificables; descartado por seguridad.
- **Sí: sin políticas de UPDATE/DELETE.** El cliente nunca edita ni borra; por defecto RLS las deniega. Operaciones administrativas van por service role fuera del navegador.
- **Sí: SELECT público.** El leaderboard necesita lectura abierta; los scores no son datos sensibles.
- **Sí: validación regex solo en registro.** Es donde se fija la contraseña; aplicarla en login bloquearía credenciales legacy sin aportar nada.
- **Sí: símbolo = cualquier no alfanumérico (`[^A-Za-z0-9]`).** Estándar y permisivo; no rechaza símbolos válidos.
- **No: validación en servidor.** Supabase ya rechaza según su política de dashboard; la regex en cliente es UX, no la última línea de defensa.
- **Sí: solo los 3 headers del checklist.** Mínimo seguro sin riesgo de romper OAuth/Supabase/scripts de juego.
- **No: CSP/HSTS/Permissions-Policy.** Potentes pero requieren afinado (CSP rompe scripts de juegos y OAuth); quedan para spec futuro.
- **Sí: políticas de Auth y warnings como pasos manuales.** Son configuración de dashboard, no código; se documentan como SPEC 14 hizo con su paso 1.
- **Sí: protección de rutas en `proxy.ts`.** Next 16 renombró `middleware.ts` → `proxy.ts`; reutiliza el `updateSession` de SPEC 14 en vez de un archivo nuevo. Imformación sobre el proxy, aqui: https://nextjs.org/docs/app/getting-started/proxy

Ejemplo: proxy.ts

'''ts
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

// This function can be marked `async` if using `await` inside
export function proxy(request: NextRequest) {
  return NextResponse.redirect(new URL('/home', request.url))
}

// Alternatively, you can use a default export:
// export default function proxy(request: NextRequest) { ... }

export const config = {
  matcher: '/about/:path*',
}
'''


- **Sí: rutas de jugar excluidas del bloqueo.** Preserva el modo invitado de SPEC 14. **Consecuencia aceptada:** el invitado solo llega a jugar por enlace directo, no desde la UI.
- **No: proteger las rutas de jugar.** Rompería el invitado; descartado.

---

## Riesgos identificados

| Riesgo                                                                         | Mitigación                                                                                    |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| Matcher de `proxy.ts` mal acotado bloquea `/juego/:id/jugar` junto al detalle. | Matcher explícito que excluye `/jugar` y `/games/*/play`; criterio de aceptación lo verifica. |
| RLS INSERT-only-authenticated rompe guardados que aún asumen invitado.         | Pasos 2-3 cierran el UI anónimo; `saveScore` solo se llama con sesión.                        |
| Headers globales (`/(.*)`) afectan rutas de assets u OAuth.                    | Solo 3 headers inocuos; sin CSP/HSTS. Smoke test revisa OAuth.                                |
| Deep link a jugar sin poder navegar confunde al usuario.                       | Consecuencia aceptada y documentada; el modal ya invita a login para guardar.                 |

---

## Lo que **no** entra en este spec

- RLS en otras tablas (no existen; `games` vive en código).
- Validación regex en login, recuperación o reset de contraseña.
- CSP, HSTS y Permissions-Policy.
- Captcha, 2FA y rate limiting a nivel de aplicación.
- Validación de contraseña en servidor.
- Migración de scores anónimos históricos a cuentas.

Cada uno, si llega, en su propio spec.
