# Puesta en marcha de Supabase producción

Lo ejecuta **una persona** desde el dashboard. Claude trabaja en dev; en prod solo puede leer `games` y `scores` (ver [Lectura para Claude](#lectura-para-claude-opcional)).

- `<PROD_URL>`: URL pública de la app (pendiente de elegir hosting).
- `<PROD_REF>`: ref del proyecto Supabase de prod.

Se puede hacer ya: 1, 2 y 5. El resto espera a `<PROD_URL>`.

## 1. Aislamiento

- [ ] No pegar en el chat ni guardar en este repo la contraseña de BD, la secret/service_role key ni tokens de prod.
- [ ] `.mcp.json` sigue con el `project_ref` de dev y `.env.local` con valores de dev.
- [ ] No ejecutar `supabase login` en esta máquina: el token daría acceso también a prod.
- [ ] Recomendado: prod en **otra organización** de Supabase, sin autorizarla en el MCP. El `project_ref` limita el MCP, pero la autorización OAuth puede abarcar toda la organización.

## 2. Base de datos

SQL Editor de prod. **Comprueba antes el nombre del proyecto.** Un archivo cada vez, en orden:

- [ ] `01_schema.sql`: aborta sin cambios si las tablas ya existen.
- [ ] `02_data.sql`: catálogo de 5 juegos. Sin scores: el leaderboard arranca vacío.
- [ ] `03_verify.sql`: las 11 filas deben decir `OK`.
- [ ] Security Advisor sin avisos inesperados.

`03_verify.sql` es para justo después de la carga: en cuanto haya scores, o si cambian los juegos o las políticas, alguna fila dará `FAIL`. Tras `04_claude_readonly.sql`, el check 4 da `FAIL` por sus 2 políticas `*_select_readonly`: es lo esperado.

## 3. Auth

Abre dev y prod en dos pestañas y copia cualquier ajuste que difiera, además de:

- [ ] Site URL: `<PROD_URL>`
- [ ] Redirect URLs: `<PROD_URL>/auth/callback` y `<PROD_URL>/auth/reset` (sin localhost)
- [ ] Email activado, con **Confirm email** activado
- [ ] Contraseña: mínimo 8; exigir minúscula, mayúscula, número y símbolo
- [ ] Leaked password protection (solo plan Pro o superior)
- [ ] Rate limits de registro y email revisados
- [ ] Plantillas de email copiadas, si se personalizaron en dev

## 4. OAuth

Credenciales nuevas, no las de dev. Callback para ambos: `https://<PROD_REF>.supabase.co/auth/v1/callback`

- [ ] Google: cliente OAuth nuevo y pantalla de consentimiento publicada
- [ ] GitHub: OAuth App nueva
- [ ] Client ID y Secret pegados en los providers de prod

## 5. SMTP

Imprescindible antes de abrir el registro por email: el servicio integrado solo envía a miembros de tu organización y con un límite muy bajo.

- [ ] Dominio propio verificado en Resend
- [ ] Resend configurado como SMTP en Auth ([guía](https://resend.com/docs/send-with-supabase-smtp))

Sin dominio, para el público solo es viable entrar con Google o GitHub.

## 6. Hosting

Variables solo en el panel del hosting:

- [ ] `NEXT_PUBLIC_SUPABASE_URL` (prod)
- [ ] `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (prod)
- [ ] `RESEND_API_KEY`
- [ ] Entornos preview con valores de **dev**

`SUPABASE_DB_PASSWORD` no hace falta. Las `NEXT_PUBLIC_*` se fijan al compilar: si cambian, recompila.

## 7. Prueba final

- [ ] Registro por email con confirmación
- [ ] Recuperar contraseña
- [ ] Google y GitHub
- [ ] Jugar con sesión, guardar score y verlo en `/salon`
- [ ] Ese score tiene `user_id` en prod y no aparece en dev

## Lectura para Claude (opcional)

`04_claude_readonly.sql` crea el rol `app_readonly` (permisos) y el usuario `claude_readonly` (login, contraseña propia). No usa la contraseña de la BD. Para revocarlo, ver el final del archivo.

- Conexión: `~/.pg_service.conf`, servicio `arcade_prod_ro` (transaction pooler, puerto 6543).
- Contraseña: solo en `~/.pgpass` (permisos 600). Nunca en el repo ni en el chat.
- Tras cambiar la contraseña, el pooler puede rechazarla un rato: espera y reintenta.
- Las tablas nuevas no son visibles sin `grant select` y política para `app_readonly`.
- [ ] Pendiente: descargar el certificado (Database Settings → SSL) y pasar de `sslmode=require` a `verify-full` con `sslrootcert`.

## Cambios posteriores

1. Claude escribe la migración en `supabase/migrations/` y la aplica en dev.
2. Se prueba en dev.
3. Tú ejecutas ese archivo en el SQL Editor de prod.

`20261228171052_harden_scores.sql` ya está incluida en `01_schema.sql`: no la ejecutes en prod.
