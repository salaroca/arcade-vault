# SPEC 10 — Controles táctiles y escalado mobile en GamePlayer

> **Status:** Implementado
> **Depends on:** SPEC 05, SPEC 07, SPEC 08, SPEC 09
> **Date:** 2026-12-05
> **Objective:** Añadir controles táctiles overlay y escalado CSS responsive al GamePlayer para que todos los juegos implementados sean jugables en dispositivos móviles con pantalla táctil.

---

## Scope

**In:**

- Detectar dispositivo táctil en `GamePlayer.tsx` (`navigator.maxTouchPoints > 0`).
- Crear componente `app/components/TouchControls.tsx` con botones D-pad + botones de acción overlay sobre el canvas.
- Escalar el contenedor CRT (y sus canvases) al viewport en móvil con CSS — sin cambiar las dimensiones lógicas del canvas.
- Mapeo de botones específico por juego: Asteroides, Tetris, Arkanoid y Serpentina.
- Los botones `touchstart` disparan `KeyboardEvent('keydown')` sintético hacia `window`; `touchend` dispara `KeyboardEvent('keyup')`.
- Estilos de los botones: píldoras semitransparentes cian, D-pad a la izquierda del canvas, botón(es) de acción a la derecha.

**Out of scope:**

- Nav, biblioteca, leaderboard lateral y resto de la plataforma (responsive general queda para otra spec).
- Swipe gestures.
- Cambiar dimensiones lógicas del canvas en ningún `game.js`.
- Detección de orientación ni mensaje de "rotá el dispositivo".
- Nuevos juegos.
- Soporte para gamepads físicos.

---

## Data model

No se introducen nuevas estructuras de datos. Los botones táctiles despachan `KeyboardEvent` sintéticos — los `game.js` existentes los reciben sin modificación.

**Mapeo de teclas por juego:**

| Juego      | D-pad ↑ | D-pad ↓   | D-pad ←   | D-pad →    | Botón A | Botón B |
| ---------- | ------- | --------- | --------- | ---------- | ------- | ------- |
| Asteroides | ArrowUp | —         | ArrowLeft | ArrowRight | Space   | —       |
| Tetris     | —       | ArrowDown | ArrowLeft | ArrowRight | ArrowUp | Space   |
| Arkanoid   | —       | —         | ArrowLeft | ArrowRight | —       | —       |
| Serpentina | ArrowUp | ArrowDown | ArrowLeft | ArrowRight | —       | —       |

Teclas no asignadas para un juego: el botón no se renderiza.

---

## Implementation plan

### Paso 1 — CSS responsive del contenedor CRT en `globals.css`

Localizar el bloque CSS del CRT (contenedor que envuelve el canvas en la pantalla de juego). Añadir breakpoint mobile para que escale al ancho del viewport manteniendo el ratio:

```css
@media (max-width: 768px) {
  .crt-container {
    width: 100vw !important;
    height: auto !important;
    aspect-ratio: 4 / 3; /* ratio por defecto para Asteroides y Arkanoid */
  }

  /* Tetris (portrait 1:2) */
  .crt-container.crt-portrait {
    aspect-ratio: 1 / 2;
  }

  /* Serpentina (cuadrado 1:1) */
  .crt-container.crt-square {
    aspect-ratio: 1 / 1;
  }
}
```

Añadir la clase variante al elemento CRT en `GamePlayer.tsx` según el juego activo:

- `crt-portrait` si `isTetris`
- `crt-square` si `isSerpentina`
- sin clase extra (ratio 4:3) en el resto

Verificar: en viewport 390px el contenedor ocupa el ancho completo sin overflow horizontal.

### Paso 2 — Crear `app/components/TouchControls.tsx`

Props:

```ts
type TouchControlsProps = {
  gameId: string;
};
```

Lógica:

- Derivar `config` del `gameId`: un objeto con las teclas activas para D-pad (up/down/left/right) y acciones (A/B). Las teclas no asignadas son `null`.
- Para cada botón activo, registrar `onTouchStart` y `onTouchEnd`:

```ts
function fireKey(key: string, type: "keydown" | "keyup") {
  window.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true }));
}
```

- `onTouchStart`: `e.preventDefault(); fireKey(key, "keydown")`
- `onTouchEnd`: `fireKey(key, "keyup")`
- El contenedor del overlay es `position: absolute; inset: 0; pointer-events: none` (los botones individuales tienen `pointer-events: auto`).

Layout del overlay:

```
┌─────────────────────────────────────┐
│  [←][↑][→]              [A]  [B]   │
│     [↓]                             │
└─────────────────────────────────────┘
```

- D-pad: grupo en esquina inferior-izquierda, margen `1rem`.
- Acciones: grupo en esquina inferior-derecha, margen `1rem`.
- Cada botón: `min-width: 48px; min-height: 48px` (tamaño mínimo táctil), forma píldora (`border-radius: 999px`), fondo `rgba(0,255,220,0.18)`, borde `1px solid rgba(0,255,220,0.5)`, color texto cian.

Verificar: renderiza sin errores con `tsc --noEmit`.

### Paso 3 — Integrar `TouchControls` en `GamePlayer.tsx`

**3a — Detectar dispositivo táctil:**

```ts
const [isTouch, setIsTouch] = useState(false);

useEffect(() => {
  setIsTouch(navigator.maxTouchPoints > 0);
}, []);
```

**3b — Envolver el canvas en un contenedor relativo (si no lo está ya):**

```tsx
<div className={`crt-container ${isTetris ? "crt-portrait" : isSerpentina ? "crt-square" : ""}`} style={{ position: "relative" }}>
  <canvas ... />
  {isTouch && <TouchControls gameId={id} />}
</div>
```

**3c — Prevenir scroll en el área del juego en mobile:**

Añadir en el div envolvente:

```tsx
onTouchMove={(e) => e.preventDefault()}
```

con `{ passive: false }` vía `useEffect` y `addEventListener` manual si el JSX no admite `passive: false`.

Verificar: `tsc --noEmit` sin errores.

### Paso 4 — Smoke test en móvil / DevTools mobile

1. Arrancar `next dev`.
2. Abrir DevTools → emulación iPhone 14 Pro (390×844).
3. Navegar a `/juego/asteroides/jugar` — verificar que el canvas ocupa el ancho completo y los botones táctiles aparecen sobre él.
4. Verificar que los botones D-pad rotan y empujan la nave; botón A dispara.
5. Navegar a `/juego/tetris/jugar` — verificar ratio portrait y botones A (rotar) / B (hard drop).
6. Navegar a `/juego/arkanoid/jugar` — solo D-pad izq/der mueve la paleta.
7. Navegar a `/juego/serpentina/jugar` — D-pad 4 direcciones controla la serpiente.
8. En escritorio (sin touch), los botones táctiles NO aparecen.
9. PAUSA/REANUDAR siguen funcionando via HUD React en mobile.
10. Los juegos no presentan regresiones en escritorio.

---

## Acceptance criteria

- [ ] En viewport ≤768px el contenedor CRT escala al ancho del viewport sin overflow horizontal.
- [ ] `TouchControls` se renderiza solo cuando `navigator.maxTouchPoints > 0`.
- [ ] D-pad aparece en esquina inferior-izquierda del canvas; botones A/B en esquina inferior-derecha.
- [ ] Tocar D-pad ← en Arkanoid mueve la paleta a la izquierda.
- [ ] Tocar D-pad ↑ en Asteroides activa el empuje; botón A dispara.
- [ ] Tocar A en Tetris rota la pieza; B hace hard-drop.
- [ ] Tocar D-pad 4 direcciones en Serpentina cambia la dirección de la serpiente.
- [ ] Sujetar un botón (touchstart sin soltar) mantiene la tecla pulsada (keydown continuo).
- [ ] En escritorio (puntero, sin touch) no se renderizan los botones.
- [ ] El scroll de la página no se activa al tocar los botones del overlay.
- [ ] `tsc --noEmit` sin errores.
- [ ] Los juegos en escritorio no presentan regresiones.

---

## Decisions

- **Sí: `KeyboardEvent` sintético.** Los `game.js` ya escuchan eventos de teclado; despachar sintéticos desde los botones táctiles no requiere modificar ningún juego. Alternativa descartada: llamar a funciones internas de cada juego directamente (acopla `TouchControls` a cada implementación).
- **Sí: CSS scaling sin cambiar dimensiones lógicas del canvas.** Los juegos calculan posiciones en píxeles lógicos; cambiar `width`/`height` del canvas rompería las colisiones. CSS `aspect-ratio` + `width: 100vw` escala solo la presentación visual.
- **Sí: detección client-side con `useEffect`.** `navigator.maxTouchPoints` no existe en SSR; inicializar en `useEffect` evita hidratación errónea.
- **Sí: botones no renderizados (en lugar de `display:none`) para teclas no asignadas.** Evita áreas táctiles invisibles que consumen eventos.
- **No: swipe gestures.** Ambiguo en Tetris (soft drop vs. pausa accidental) y en Asteroides (5 acciones no mapeables a 4 swipes). Botones virtuales son más predecibles.
- **No: responsive del resto de la plataforma.** Fuera de scope; añade complejidad sin relación directa con los controles del juego. Queda para una spec dedicada.

---

## Identified risks

| Riesgo                                                                            | Mitigación                                                                                                                    |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `KeyboardEvent` sintético ignorado por algunos juegos (flags `isTrusted`)         | Verificar en cada `game.js` que usa `e.key` y no `e.isTrusted`; los juegos actuales no comprueban `isTrusted`.                |
| `touchstart` con `preventDefault` en el contenedor bloquea el scroll de la página | Aplicar `preventDefault` solo dentro del área de los botones, no en el contenedor CRT completo.                               |
| Clase CSS del contenedor CRT desconocida hasta leer `GamePlayer.tsx`              | Leer `GamePlayer.tsx` en paso 1 de la implementación para confirmar el nombre real de la clase antes de añadir el breakpoint. |
| Botones demasiado pequeños en dispositivos de alta densidad                       | Mínimo `48×48 CSS px` siguiendo WCAG 2.5.5; en dpi alto el tamaño físico se mantiene.                                         |
