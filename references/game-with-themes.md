# Juegos con Skins — Arcade Vault

Referencia de qué juegos tienen el sistema de skins implementado y qué paletas están activas.

| ID           | Título     | default | neon | retro | Notas                                                                                       |
| ------------ | ---------- | :-----: | :--: | :---: | ------------------------------------------------------------------------------------------- |
| `asteroides` | ASTEROIDES |   ✅    |  ✅  |  ✅   | Colores inline migrados a `PAL.*` (vars `--g-*`)                                            |
| `tetris`     | TETRIS     |   ❌    |  ❌  |  ❌   | —                                                                                           |
| `arkanoid`   | ARKANOID   |   ✅    |  ✅  |  ✅   | Bloques/explosiones: spritesheet + hue-rotate (Opción A). Fondo/HUD/paddle/bola con `PAL.*` |
| `serpentina` | SERPENTINA |   ✅    |  ✅  |  ✅   | Colores inline migrados a `PAL.*`; frutas PNG multicolor sin reskin (intencional)           |

## Leyenda

- ✅ Skin implementado y verificado en modo oscuro
- ❌ Pendiente
- ⚠️ Implementado parcialmente o con limitaciones
