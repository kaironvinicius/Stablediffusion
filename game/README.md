# Morgana Steel - Robots & Gangsters

Plataformas 2D noir. Ahora mismo contiene el Nivel 1, "Bajo las Órdenes". Todo el arte y
el sonido se generan por código; no hay archivos de imagen ni de audio.

```bash
npm install
npm run dev      # servidor de desarrollo
npm run build    # versión final en dist/
npm run export   # un solo archivo en export/index.html, listo para compartir
```

| Acción | Teclado | Mando |
| --- | --- | --- |
| Moverse | Flechas o A/D | Stick izquierdo |
| Correr | Shift | R2 |
| Saltar | Espacio, arriba o W | A (X en PlayStation) |
| Usar | E | Y (Triángulo) |
| Golpear | J o X | X (Cuadrado) |
| Diálogos | Arriba/abajo y espacio | Stick y A |
| Silenciar | M | |
| Pantalla completa | F, o el icono junto a los corazones | |

- `src/art.ts`: personajes, ciudad y objetos.
- `src/main.ts`: el nivel (posiciones al principio del archivo), historia y control.
- `src/thug.ts`: comportamiento de los matones robot.
- `src/lift.ts`: grúas.
- `src/dialog.ts`: caja de diálogo y decisiones.
- `src/audio.ts`: efectos sintetizados.
