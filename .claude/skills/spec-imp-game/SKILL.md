---
name: spec-imp-game
description: Implements an approved game spec exactly like /spec-impl (branch, step-by-step with diff reviews) and, once implementation finishes, chains two agents sequentially — first skin-designer, then mobile-porter — to skin the game and make it playable on touch screens.
disable-model-invocation: true
argument-hint: <NN-spec-name | game-id>
allowed-tools: Task, Read, Glob, Grep, Edit, Write, AskUserQuestion, Bash(git status:*), Bash(git branch:*), Bash(git checkout:*), Bash(git log:*), Bash(git diff:*), Bash(git stash:*), Bash(git add:*), Bash(git commit:*), Bash(git show:*), Bash(cat:*), Bash(ls:*)
---

# /spec-imp-game — Implement a game spec, then skin + port to mobile

Este comando es **idéntico a `/spec-impl`** en la fase de implementación, y añade una
fase final propia: al terminar, encadena los agentes `skin-designer` y `mobile-porter`
sobre el juego implementado, **uno después del otro, nunca en paralelo**.

---

## Fases 1–4 — Implementar la spec (delegado en `/spec-impl`)

**No reimplementes la lógica de implementación aquí.** La fuente de verdad es el skill
`spec-impl`.

1. Lee `.claude/skills/spec-impl/SKILL.md`.
2. Ejecuta **todas sus fases (1, 2, 3 y 4) exactamente tal cual**, usando el mismo
   `$ARGUMENTS` que recibió este comando. Eso incluye:
   - Fase 1 — localizar la spec en `specs/`.
   - Fase 2 — validar que el estado significa "Approved" (si no, **detente** y muestra su
     mensaje de error estándar; **no** pases a la Fase 5).
   - Fase 3 — comprobar working tree, crear/cambiar de rama, mostrar el resumen de la spec.
   - Fase 4 — implementar paso a paso con pausas para revisar el diff, respetando los
     flags `AutoCreateBranch` y `AutoCommitSteps`.
3. **No continúes a la Fase 5** hasta que la Fase 4 haya terminado correctamente — es
   decir, todos los pasos del plan de implementación implementados (esa fase termina
   recordando verificar los criterios de aceptación).

**Gate estricto:** si en cualquier punto `spec-impl` se detuvo —estado no "Approved",
working tree sucio sin resolver, el usuario abortó, o una ambigüedad sin decidir— **no
lances ningún agente**. La Fase 5 solo ocurre tras una implementación completada.

---

## Fase 5 — Encadenar skin-designer → mobile-porter

Esto es lo propio de `/spec-imp-game`. Solo se ejecuta tras completar la Fase 4.

### Paso A — Resolver el `game-id`

Los agentes `skin-designer` y `mobile-porter` reciben el **ID del juego** como argumento,
no el nombre de la spec. Determínalo así:

1. Si la spec implementada vive bajo `specs/game-jam/<id>/<variante>.md` → el `game-id`
   es el nombre de la **carpeta padre** (`<id>`).
2. Si no, deriva el candidato del slug de la spec y **confírmalo** contra el set
   `IMPLEMENTED` de `app/data/games.ts`.
3. Si sigue siendo ambiguo o no aparece en `IMPLEMENTED` → **pregunta al usuario** con
   AskUserQuestion cuál es el `game-id`. **No adivines.**

### Paso B — Confirmar con el usuario

Avisa antes de lanzar nada:

```
✅ Implementación de la spec terminada.

Ahora voy a encadenar, uno tras otro (no en paralelo), para el juego `<game-id>`:
  1. skin-designer   → aplica los 3 skins (default, neon, retro)
  2. mobile-porter   → lo hace jugable en pantalla táctil

¿Procedo?
```

Espera confirmación explícita. Si el usuario dice que no, detente aquí: la spec ya quedó
implementada.

### Paso C — Lanzar los agentes en secuencia (¡nunca en paralelo!)

1. Lanza **skin-designer** con una única llamada `Task`:
   - `subagent_type: skin-designer`
   - `prompt`: el `game-id` resuelto.
   - **Espera a que termine.** No emitas la segunda llamada hasta que esta vuelva.
   - Resume al usuario lo que hizo el agente.

2. **Solo después** de que skin-designer haya completado, lanza **mobile-porter** con otra
   llamada `Task`:
   - `subagent_type: mobile-porter`
   - `prompt`: el mismo `game-id`.
   - Espera a que termine y resume el resultado.

**Regla dura:** una llamada `Task` por mensaje. La llamada a `mobile-porter` **jamás** va
en el mismo bloque que la de `skin-designer`; va en un turno posterior, una vez recibido
el resultado del primero.

### Paso D — Cierre

Cuando ambos agentes hayan terminado:

```
✅ Juego `<game-id>` implementado, skineado y portado a mobile.

Siguiente paso: verifica los criterios de aceptación de la spec y, si todo pasa, actualiza
su estado a "Implementado" y haz el commit final antes de mergear la rama.
```

---

## Resumen del comportamiento esperado

```
/spec-imp-game frogger-core   (o 11-frogger, o frogger)

  Fases 1–4  →  Idénticas a /spec-impl: localiza la spec, valida "Approved",
                crea rama, implementa paso a paso con pausas.
  Fase 5     →  Resuelve game-id (p.ej. `frogger` desde specs/game-jam/frogger/)
                Pide confirmación
                Task → skin-designer(frogger)   … espera …
                Task → mobile-porter(frogger)   (en un turno posterior)

/spec-imp-game 02-draft-feature   (estado: Draft)

  Fase 2     →  ❌ se bloquea igual que /spec-impl, muestra el error
                NO crea rama, NO toca código, NO lanza agentes.
```
