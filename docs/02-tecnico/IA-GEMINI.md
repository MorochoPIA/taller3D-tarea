# IA: qué alcanza gratis con Gemini y qué cuesta el 2D/3D

Consultado en la documentación oficial el **2026-12-02**:
<https://ai.google.dev/gemini-api/docs/pricing> y
<https://ai.google.dev/gemini-api/docs/rate-limits>. Los precios y límites cambian sin
aviso: antes de publicar, revisar AI Studio.

## Resumen en una línea

- **Texto: sí es gratis.** Gemini Flash tiene free tier para armar el prompt.
- **Imagen 2D: NO es gratis.** No hay free tier para los modelos de imagen; se paga por
  imagen (~$0.0336 la más barata).
- **3D: Gemini no hace 3D.** El `.GLB` sale de Hunyuan3D en Hugging Face, y ahí el plan
  gratis da **5 minutos de GPU al día**, o sea unos **5 modelos 3D diarios**.

## 1. Texto (armar el prompt)

`gemini-3.6-flash` figura como **"Free of charge"** en entrada y salida de tokens. Sirve
para lo que ya hace `ai-3d.js`: convertir la idea del cliente en un prompt de imagen.

Los límites de peticiones por minuto y por día dependen del proyecto y se ven en
<https://aistudio.google.com/rate-limit>. No están fijos en la documentación: Google los
ajusta. Un proyecto nuevo en free tier aguanta de sobra el uso de una demo y de un taller
pequeño; para volumen alto hay que pasar a pago.

Aviso de privacidad: en free tier, Google puede usar el contenido para mejorar sus
productos. Si el cliente manda diseños confidenciales, eso importa.

## 2. Imagen 2D (el render del letrero o la figura)

Los modelos de imagen **no tienen free tier**: la columna "Free Tier" dice
*"Not available"*. Se cobra por imagen generada.

| Modelo | Precio por imagen (1K) | Notas |
|---|---|---|
| `gemini-3.1-flash-lite-image` | **~$0.0336** | el más barato; por lote ~$0.0168 |
| `gemini-3.1-flash-image` | ~$0.0336 | "Nano Banana 2"; más calidad, mismo precio base |
| `gemini-2.5-flash-image` | **~$0.039** | el que usa el código hoy; **se apaga el 2027-03-15** |

Cuentas rápidas con el más barato:

- 10 imágenes ≈ **$0.34**
- 50 imágenes ≈ **$1.68**
- 100 imágenes ≈ **$3.36** (con Batch API, la mitad: ~$1.68)
- 1.000 imágenes ≈ **$33.60**

Para un taller que genera 100 diseños al mes, son menos de $4 al mes. El problema no es el
precio, es que **no hay gratis**: sin saldo en la cuenta de facturación, la llamada falla.

Recomendación: cambiar `GEMINI_IMAGE_MODEL` a `gemini-3.1-flash-lite-image` y sacar
`gemini-2.5-flash-image` antes de marzo de 2027.

## 3. Modelo 3D (.GLB)

Gemini **no genera malla 3D**. El flujo actual es:

1. Gemini Flash arma el prompt (gratis).
2. Gemini genera la imagen de referencia (de pago).
3. Hunyuan3D-2.1, en un Space de Hugging Face, convierte la imagen en `.GLB`.

El Space `tencent/Hunyuan3D-2.1` usa ZeroGPU. La documentación de Hugging Face dice:

- **Gratis: 5 minutos de GPU por día** (300 segundos).
- **PRO: 40 minutos por día** (8 veces más), con prioridad en la cola y créditos extra.

En el código del Space, `shape_generation` reserva **60 segundos** por llamada
(`@spaces.GPU(duration=60)`). Entonces:

```
300 s / 60 s = 5 generaciones 3D al día (gratis)
2.400 s / 60 s = 40 al día (PRO)
```

En la práctica es un poco menos: la cola, la descarga del modelo y la textura
(`generation_all` pide 180 s) consumen aparte. Contar **4 a 5 modelos 3D diarios** con
margen, y **1 o 2** si además se texturiza.

No hay precio oficial de "Hunyuan3D por llamada": es un Space compartido. Si el taller
necesita más volumen, las salidas son:

- Pagar Hugging Face PRO (~$9/mes) para 40 min/día.
- Alquilar una GPU por horas (RunPod, Lambda) y correr Hunyuan3D aparte.
- Usar un servicio 3D de pago (Meshy, Tripo) con precio por modelo.

## 4. Claves necesarias

| Variable | Dónde se saca | Para qué |
|---|---|---|
| `GEMINI_API_KEY` | <https://aistudio.google.com/apikey> | texto e imágenes |
| `HF_TOKEN` | <https://huggingface.co/settings/tokens> (token de lectura) | entrar a los Spaces de 3D |

Se cargan como **variables de entorno en Render** (panel del servicio → Environment), o en
`.env` para local. **Nunca en el frontend**: cualquier clave que llegue al navegador la
puede leer cualquiera con F12.

Modelos y Space también son variables:

```
GEMINI_TEXT_MODEL=gemini-3.6-flash
GEMINI_IMAGE_MODEL=gemini-3.1-flash-lite-image
HF_3D_SPACE=tencent/Hunyuan3D-2.1
```

## 5. Cómo quedó el código (ADR-016)

El cambio de KW-054 ya está hecho: `ai-3d.js` no llama a ningún proveedor directamente.

1. **Todo pasa por el backend.** El navegador pide a `/api/ia/prompt`,
   `/api/ia/imagen-2d` o `/api/ia/modelo-3d`; `server/ia.js` habla con Gemini
   (`x-goog-api-key`) y con el Space de Hunyuan3D por Gradio HTTP. Las claves solo viven
   en el servidor.
2. **La 2D es pública, la 3D no.** `imagen-2d` no exige sesión (es la opción barata y el
   invitado tiene que poder verla), pero lleva límite por IP y tope diario
   (`IA_MAX_IMAGENES_DIA`). `modelo-3d` pasa por `requireAuth` y tiene su propio tope
   (`IA_MAX_3D_DIA`).
3. **Sin clave se avisa.** `GET /api/ia/estado` dice qué está configurado; si falta
   `GEMINI_API_KEY`, la generación responde 503 `IA_NO_CONFIGURADA` con un mensaje claro.
4. **El pulido del prompt tiene respaldo local.** Si Gemini no está o falla, el servidor
   arma el prompt con la plantilla del taller y la demo sigue.

Pendiente: cargar las claves reales y hacer una generación de prueba. Mientras no estén,
la demo no debe prometer generación 3D "ilimitada" ni "gratis".

## 6. Estimado para la presentación

- Probar el flujo completo unas 20 veces: ~20 imágenes ≈ **$0.67** + unos 5 modelos 3D
  gratis (si alcanza la cuota del día).
- Dejar la generación 3D para el final del día o para PRO: con 5 minutos diarios, una
  demostración con varios intentos agota la cuota rápido.
- Si no hay saldo para imágenes, el sistema debe decirlo claro ("la generación con IA no
  está disponible"), no quedarse colgado.

## 7. Lo que no está confirmado

- Los límites exactos de RPM/RPD del free tier de texto para la cuenta del taller: se ven
  en AI Studio con la sesión iniciada.
- Los precios de Hugging Face PRO y de GPUs externas: cambian y no los fijamos aquí.
- El costo real por modelo 3D texturizado: depende del tiempo de GPU que consuma cada
  intento, no solo de los 60 s reservados.
