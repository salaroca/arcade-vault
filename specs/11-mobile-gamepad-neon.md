# SPEC 11 — Gamepad neón MK-II para controles táctiles

> **Status:** Aprobado
> **Depends on:** SPEC 10
> **Date:** 2026-12-07
> **Objective:** Rediseñar el componente `TouchControls` para que replique visualmente el gamepad neón MK-II de la referencia (D-pad en cruz con glow y hub pulsante, botones A/B circulares con glow y anillos), manteniendo el mapeo de teclas y la arquitectura actuales.

---

## Scope

**In:**

- Rediseño del markup de `app/components/TouchControls.tsx` para reproducir la estructura del gamepad de referencia (`references/gamepad-assets/gamepad.html`):
  - D-pad en **cruz** con botones cuadrados redondeados y flechas SVG (↑ → ↓ ←).
  - Hub central decorativo con gema rómbica pulsante.
  - Botones de acción circulares **A** (magenta) y **B** (cian) con letras en fuente pixel, glow y anillo (ring).
  - Chrome del panel: contenedor con borde neón, borde interno, textura de puntos y sombra/glow.
- Rediseño de los estilos en `app/globals.css` (bloque `.touch-pad` y descendientes) portando el CSS de la referencia y adaptándolo a las variables del proyecto (`--cyan`, `--magenta`, `--pixel`, `--mono`).
- D-pad **siempre en cruz completa**: las direcciones no asignadas a un juego se renderizan **atenuadas y sin interacción** (estado disabled).
- Feedback visual `:active` al pulsar cada botón (glow + hundido), portado de la referencia.

**Out of scope:**

- Cambiar el mapeo de teclas por juego (se conserva `GAME_CONFIGS` tal cual).
- Cambiar la condición de visibilidad: sigue apareciendo **solo en táctil** (`navigator.maxTouchPoints > 0`, ya resuelto en SPEC 10).
- Mostrar el gamepad en pantallas pequeñas no táctiles.
- Highlight de los botones virtuales al pulsar el teclado físico (la referencia lo hace; aquí no, porque el gamepad solo se monta en táctil).
- Botones de acción no asignados: se **ocultan** (no se renderiza círculo vacío). No forman una estructura fija como el D-pad.
- Escalado del CRT, aspect-ratios y detección táctil (ya cubiertos por SPEC 10).
- Nuevos juegos, swipe gestures, gamepads físicos.

---

## Data model

No se introducen nuevas estructuras de datos. Se conserva `GAME_CONFIGS: Record<string, GameConfig>` y `KeyDef` existentes. El `label` de las direcciones deja de usarse para pintar texto (se sustituye por flechas SVG según la posición); el `label` de A/B se sustituye por las letras fijas "A"/"B". `key` y `code` se mantienen y se siguen despachando como `KeyboardEvent` sintético.

---

## Implementation plan

### Paso 1 — Rediseñar markup de `TouchControls.tsx`

Conservar: `"use client"`, `GAME_CONFIGS`, `KeyDef`, `fireKey`, y la condición `if (!config) return null`.

Reestructurar el render a la jerarquía de la referencia:

```tsx
<div className="gp" role="group" aria-label="Gamepad">
  <div className="gp-body">
    <div className="gp-col gp-col-left">
      <div className="gp-dpad">
        <DpadBtn def={up} dir="up" />
        <DpadBtn def={right} dir="right" />
        <DpadBtn def={down} dir="down" />
        <DpadBtn def={left} dir="left" />
        <div className="dp-hub" aria-hidden="true">
          <span className="dp-hub-gem" />
        </div>
      </div>
    </div>
    <div className="gp-col gp-col-right">
      <div className="gp-actions">
        {b && <ActionBtn def={b} letter="B" variant="b" />}
        {a && <ActionBtn def={a} letter="A" variant="a" />}
      </div>
    </div>
  </div>
</div>
```

- **`DpadBtn`**: recibe `def: KeyDef | null` y `dir`. Renderiza `<button class="dp dp-<dir>">` con la flecha SVG correspondiente (paths de la referencia). Si `def` es `null`: añadir clase `dp-disabled`, `disabled`, `aria-disabled`, y **no** registrar `onTouchStart/End` ni despachar teclas.
- **`ActionBtn`**: recibe `def: KeyDef`, `letter`, `variant` (`"a" | "b"`). Renderiza `<button class="ab ab-<variant>">` con `<span class="ab-ring" />` y `<span class="ab-letter">{letter}</span>`. Solo se renderiza si `def` no es `null`.
- Handlers táctiles (iguales a los actuales): `onTouchStart` → `preventDefault` + `fireKey(key, code, "keydown")`; `onTouchEnd`/`onTouchCancel` → `fireKey(..., "keyup")`. `tabIndex={-1}`.

Verificar: `tsc --noEmit` sin errores.

### Paso 2 — Portar estilos del gamepad a `globals.css`

Reemplazar el bloque actual `.touch-pad` → `.action-a` (líneas ~1075–1151) por los estilos de la referencia, renombrando el selector raíz a `.gp` y adaptando valores:

- Usar variables del proyecto donde existan: `--cyan`, `--magenta`, `--pixel` (fuente pixel), `--mono`. Si la referencia usa literales (`#00f5ff`, `#ff006e`), mapearlos a las variables del proyecto cuando el tono coincida.
- Portar: `.gp`, `.gp::before`, `.gp::after`, `.gp-body`, `.gp-col`, `.gp-col-left/right`, `.gp-dpad`, `.dp`, `.dp .dp-arrow`, `.dp.on/:active`, posiciones `.dp-up/down/left/right`, `.dp-hub`, `.dp-hub-gem`, `@keyframes pulse-led`, `.gp-actions`, `.ab`, `.ab.a/.ab.b`, `.ab-letter`, `.ab-ring`, estados `:active`.
- Añadir `.dp-disabled`: opacidad reducida (~0.3), `cursor: default`, sin hover/active glow, `pointer-events: none`.
- Portar el bloque `@media (max-width: 620px)` de la referencia (tamaños reducidos del D-pad, hub y botones A/B).
- Mantener `touch-action: none` y `user-select: none` en los botones interactivos.
- Eliminar los selectores huérfanos que dejen de usarse (`.dpad-gap`, `.dpad-btn`, `.action-btn`, `.action-b`, `.action-a`, `.touch-pad`, `.dpad`, `.action-btns`) para no dejar CSS muerto.

Verificar: no quedan referencias en el código a las clases viejas (`grep` de `dpad-btn`, `action-btn`, `touch-pad`).

### Paso 3 — Comprobar integración en `GamePlayer.tsx`

No requiere cambios: `{isTouch && <TouchControls gameId={id} />}` ya monta el componente bajo el CRT. Confirmar que el nuevo `.gp` encaja en ese hueco sin romper el layout vertical de la pantalla de juego (CRT → gamepad → acciones móviles).

### Paso 4 — Smoke test en DevTools mobile

1. `next dev` + DevTools emulación iPhone 14 Pro (390×844).
2. `/juego/asteroides/jugar`: D-pad muestra cruz completa; ↓ atenuado y no responde; ↑ ← → empujan/rotan; botón **A** (magenta) dispara; no hay botón B.
3. `/juego/tetris/jugar`: ↑ atenuado; ← → ↓ mueven; **A** rota, **B** hard-drop.
4. `/juego/arkanoid/jugar`: solo ← → activos; ↑ ↓ atenuados; sin botones A/B.
5. `/juego/serpentina/jugar`: las 4 direcciones activas; sin A/B.
6. Verificar glow/hundido al pulsar (`:active`) y la gema del hub pulsando.
7. En escritorio (sin touch) el gamepad no aparece.

---

## Acceptance criteria

- [ ] El D-pad se renderiza como cruz con flechas SVG y hub central con gema pulsante.
- [ ] Las direcciones no asignadas a un juego aparecen atenuadas y no despachan teclas al tocarlas.
- [ ] Los botones de acción son círculos con letra "A" (magenta) y "B" (cian) en fuente pixel; los no asignados no se renderizan.
- [ ] Al mantener pulsado un botón activo se dispara `keydown` continuo y muestra estado `:active` (glow + hundido).
- [ ] El mapeo de teclas por juego es idéntico al de SPEC 10 (Asteroides, Tetris, Arkanoid, Serpentina).
- [ ] El gamepad solo aparece en dispositivos táctiles.
- [ ] No quedan en el CSS las clases antiguas (`touch-pad`, `dpad-btn`, `action-btn`, etc.).
- [ ] `tsc --noEmit` sin errores.
- [ ] Sin regresiones en escritorio.

---

## Decisions

- **Réplica completa de la referencia.** El usuario quiere fidelidad visual al gamepad MK-II, incluyendo chrome del panel, hub con gema pulsante y anillos de los botones A/B. Alternativa descartada: versión neón simplificada sin adornos.
- **D-pad siempre en cruz, direcciones no asignadas atenuadas.** Más fiel a la referencia y da estructura estable entre juegos. Alternativa descartada: ocultar con hueco (comportamiento SPEC 10).
- **Letras A/B genéricas** en vez de símbolos por juego (ROT/⚡/▼). Consistencia visual con la referencia; el `key`/`code` real se conserva.
- **Botones de acción no asignados se ocultan** (no se atenúan como el D-pad). No forman una estructura de cruz fija; un círculo vacío sería ruido (ej. Arkanoid sin acciones).
- **Sin highlight por teclado físico.** La referencia ilumina botones con keydown, pero aquí el gamepad solo se monta en táctil, así que no aporta. Solo feedback `:active`.
- **Visibilidad sin cambios (solo táctil).** Se mantiene la condición de SPEC 10; no se añade breakpoint para pantallas pequeñas no táctiles.

---

## Identified risks

| Riesgo                                                                                    | Mitigación                                                                                                  |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Colisión de nombres de clase `.gp*` / `.ab` / `.dp` con estilos existentes en el proyecto | Hacer `grep` de esos prefijos en `globals.css` antes de portar; prefijar o anidar bajo `.gp` si hay choque. |
| El nuevo panel `.gp` desborda horizontalmente en viewports estrechos (≤360px)             | Portar y verificar el `@media (max-width: 620px)` de la referencia; `max-width: 100%` en `.gp`.             |
| CSS muerto si no se limpian las clases antiguas                                           | Paso 2 exige eliminar selectores huérfanos y verificar con `grep`.                                          |
