# Material multimedia del portafolio

Aquí van **solo archivos reales** del taller. No se generan fotos, videos ni reseñas
falsas: si no hay archivo, la tarjeta queda marcada como "Sin foto todavía".

## Estructura

```
assets/
└── trabajos/
    ├── letrero-neon.jpg
    ├── letrero-pvc.jpg
    ├── letras-3d.jpg
    ├── llaveros.jpg
    ├── reconocimiento-trofeo.jpg
    └── proceso-impresion.mp4
```

## Cómo publicar un trabajo

1. Copia el archivo a `assets/trabajos/` con uno de los nombres de arriba.
2. Abre `galeria.js` y cambia `archivo: null` por la ruta, por ejemplo:
   ```js
   archivo: 'assets/trabajos/letrero-neon.jpg'
   ```
3. Recarga la portada. Si el archivo no existe, la tarjeta vuelve al marcador.

Para un video de YouTube en vez de un archivo local, se puede cambiar la tarjeta por un
`<iframe>` de YouTube en `index.html`. No poner videos de terceros como si fueran trabajos
propios.

## Recomendaciones

- Fotos: 1200 px de ancho, JPG o WebP, bien iluminadas, con el producto terminado y sin
  fondo desordenado.
- Videos: 10-20 s, MP4 (H.264), horizontal, sin audio si es solo proceso.
- No subir fotos de clientes sin permiso; si aparece una persona, pedir autorización.
- Evitar archivos pesados: el repo es público y el historial de git crece con cada cambio.

## Datos pendientes (no inventar)

- Dirección exacta del local o enlace de Google Maps → cambiar `MAPS_QUERY` y poner
  `MAPS_CONFIGURADO = true` al final de `index.html`.
- Reseñas: se muestran en el perfil de Google Maps, no se copian a mano al portal.
