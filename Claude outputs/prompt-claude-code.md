# Proyecto: Inspecciones vehiculares desde el celular (LPS)

Vas a trabajar sobre dos repositorios de La Perseverancia Seguros para completar y endurecer una app web de autoinspección de vehículos. Trabajá por fases, con un punto de control al final de cada una (ver "Reglas de trabajo"). Toda la interfaz y los mensajes al usuario van en español rioplatense.

## Contexto

**Cómo se usa:** la compañía genera un link de un solo uso y se lo manda al asegurado (por WhatsApp o mail). El asegurado lo abre en su celular, responde unas preguntas, saca las fotos del vehículo y envía. No es una app para instalar: se usa una sola vez, desde el navegador.

**Repositorios:**

1. **Frontend** — `C:\Proyectos\inspecciones`. Angular 19 (módulos, no standalone), NgRx, TensorFlow.js con COCO-SSD (detector de vehículos), tesseract.js 7 (lectura de patente). Archivos con finales de línea CRLF: respetalos.
2. **Backend** — `C:\xampp\htdocs\app_inspecciones_back`. Symfony (PHP) sobre XAMPP en Windows, SQL Server (base GLM), JWT con lexik, CORS con nelmio. Repo en GitLab `laperseveranciaseguros.sistemas/app_inspecciones_back`.

**Circuito actual del backend:**

1. `POST /api/generar_enlace` (con JWT, lo llama GLM o `info@lps.com.ar`) recibe `inspeccion` y `rama`, cifra "inspeccion,rama" (AES-128-CBC) y guarda el link en `LPS_Inspecciones_enlace` con Estado = 1.
2. `GET /index?id=<hash>` valida el link y redirige a `URL_REDIRECCION_FRONT?id=...&lps=...&inspeccion=...&hash2=<JWT>`.
3. `POST /solicitar_datos` (id, telefono) devuelve `informacion` (etapas o pantallas por rama desde `LPS_Inspecciones_datos`: título, descripción, html, imagen, capturaFoto, botón, posición; el parabrisas solo si la cobertura lo requiere), `preguntas` (027 KILOMETRAJE, 006 VTV SI/NO, CartaDanio), `inspeccion` y `rama`.
4. `POST /api/grabar_inspeccion` (multipart: rama, inspeccion, carga_imagenes, `imagenes[i][id|link|descripcion|latitud|longitud|direccion|localidad|provincia|info_fraude|file]`, `preguntas[i][id|descripcion|respuesta|observaciones]`). Verifica link activo y TTL (`TTL_ENLACE` = 24 h), guarda las fotos en disco (`FILES_BASE`), las comprime, genera links de descarga cifrados, llama al web service de GLM (`Rest::grabar_inspeccion_glm`), guarda la carta de daño en `InspecNov.InsNObs` y marca el link con Estado = 0.
5. `GET /api/descargar_imagen?id=<hash>` sirve la foto (la consume GLM).

Hay un frontend viejo en JavaScript puro en `public/js` + `templates/` del backend que hace este recorrido. Usalo como referencia del contrato.

**Estado actual del frontend (cambios SIN commitear):** flujo Inicio → Datos (paso 1) → Fotos (paso 2) → Revisión y envío (paso 3). Incluye:

- 5 tomas fijas en `camera-capture/models/tomas.ts`.
- Vista previa con aceptar o repetir.
- Detección de vehículo en vivo y al capturar.
- Control de calidad: brillo y varianza del laplaciano, en `core/utils/calidad-imagen.ts`.
- OCR de patente.
- GPS por foto.
- Fotos redimensionadas a 1600 px, JPEG 0.8.
- Diálogo de confirmación propio (`ConfirmacionService`).
- Guards de ruta.
- Store `inspeccion` + store `imagenVehiculo`, con estados de subida y reintentos.
- `environment.baseURL` está vacío.
- El servicio `core/services/imagen-vehiculo.service.ts` envía a endpoints INVENTADOS (`/inspecciones`, `/agregarImagen`) que no existen en el backend.

**Lecciones ya aprendidas (no las redescubras):**

- **tesseract.js es CommonJS:** con `import()` dinámico, las funciones vienen en `.default` (ya resuelto en `patente-ocr.service.ts`).
- **No uses `PSM.SPARSE_TEXT`:** devuelve texto vacío con patentes. Dejá el modo de segmentación en AUTO y solo la lista de caracteres permitidos.
- **El OCR necesita tiempo límite:** si no puede descargar sus archivos, queda colgado. Ya hay un timeout de 45 s.
- **El backend espera la foto como texto base64:** el frontend viejo manda un `File` cuyo contenido es el dataURL en texto, y `GrabarService::generar_link_imagen` hace `base64_decode` del contenido. Si se manda un JPEG binario, la foto queda corrupta.
- **Presupuesto de estilos:** subí `anyComponentStyle` en `angular.json` a 6 kB / 10 kB porque los estilos de la cámara superaban 4 kB.
- **Pruebas E2E:** Playwright con Chromium y `--use-fake-device-for-media-stream --use-fake-ui-for-media-stream`, y `--use-file-for-fake-video-capture=<archivo.y4m>` para simular la cámara con una imagen (por ejemplo, una patente generada con PIL y convertida con ffmpeg). Los pedidos al backend se simulan con `page.route`.
- **Pantalla completa:** la cámara entra en pantalla completa y sale en `ngOnDestroy`.

## Reglas de trabajo

1. **Git:** antes de tocar nada, creá una rama en cada repo (`feature/inspecciones-v2`) y commiteá el estado actual del frontend tal como está ("wip: estado previo"). Commits chicos y descriptivos. No hagas push ni merge sin que te lo pida.
2. **Puntos de control:** al final de cada fase, parate y mostrame un resumen corto: qué cambió, cómo lo probaste, qué quedó pendiente y qué decisiones necesitás de mí. No avances a la siguiente fase sin mi OK.
3. **Decisiones abiertas:** si una fase depende de una decisión que no está tomada (ver "Decisiones pendientes"), preguntame antes de empezar esa fase. No inventes proveedores, endpoints de terceros ni datos de GLM.
4. **Secretos y entornos:**
   - No leas ni muestres valores de `.env*`, `config/jwt/*.pem` ni credenciales; podés mencionar los nombres de las variables.
   - No apuntes a la base de producción, no llames al web service real de GLM y no mandes WhatsApp ni mails reales. Usá dobles de prueba (mocks), sandbox o una base local.
5. **Base de datos:** cambios de esquema como scripts SQL versionados (en `migrations/` o `sql/`, para SQL Server), con su script de reversión. Me los mostrás antes de ejecutarlos y no los ejecutás vos contra ninguna base compartida.
6. **Compatibilidad:** mantené funcionando el frontend viejo (`public/js`) mientras el nuevo no lo reemplace oficialmente, o avisame si un cambio lo rompe.
7. **Calidad:**
   - Frontend: `ng build` de producción sin errores; tests unitarios para reducers, effects y servicios nuevos; E2E con Playwright de los flujos principales.
   - Backend: PHPUnit para servicios y controladores nuevos.
   - No dejes código comentado ni `console.log` de depuración.
8. **Compatibilidad Android/iOS como criterio de aceptación de cada fase** (detalle en la fase 8): cada pantalla nueva tiene que verse bien al menos en 320×568, 390×844 y 844×390, y no depender de APIs que no existen en iPhone.

## Decisiones pendientes (preguntámelas cuando corresponda)

- **WhatsApp:** proveedor y número de WhatsApp Business (Meta Cloud API, Twilio, Botmaker…); plantillas de mensaje.
- **Datos en GLM:** dónde están la patente y el teléfono del asegurado y cómo consultarlos.
- **Infraestructura de validación en servidor:** todo en PHP/XAMPP, un servicio aparte (por ejemplo Python con detección de vehículos y lectura de patentes), o una API externa.
- **Plazos:** duración del link de corrección y espera entre intentos.
- **Escalamiento:** canal y destinatarios para avisar al productor y a la compañía.
- **Frontend en producción:** si la app Angular reemplaza al frontend que recibe la redirección (`URL_REDIRECCION_FRONT` hoy apunta a `localhost:8100/home` en desarrollo) y en qué URL se va a publicar.
- **OCR en el celular:** eliminarlo o dejarlo solo como ayuda. Mi recomendación es que la decisión la tome el servidor y el celular no descargue Tesseract.

## Fases

### Fase 0 — Preparación y diagnóstico

- Ramas y commit del estado actual.
- `npm install` en el frontend y `composer install` en el backend si hace falta.
- Corré las builds y los tests existentes y anotá qué falla.
- Mapeá el contrato real del backend leyendo controladores, DTOs, Form Types, validadores, repositorios y el frontend viejo. Documentalo en `docs/contrato-api.md` del frontend: endpoints, campos, formatos y respuestas de error.
- Entregable: diagnóstico + contrato documentado.

### Fase 1 — Revisión de seguridad (los dos repos)

Hacela antes de diseñar los endpoints nuevos.

- Entregable: `docs/revision-seguridad.md` con cada hallazgo: severidad, archivo y línea, escenario de ataque concreto y corrección propuesta.
- No corrijas nada hasta que yo priorice.
- Revisá al menos estas pistas (verificá cada una, pueden estar mal):
  - `/api/grabar_inspeccion` es público y toma `inspeccion` y `rama` del cuerpo, no del link ni del JWT `hash2`. ¿Alguien puede enviar fotos a una inspección ajena conociendo o adivinando el número?
  - El nombre del archivo se arma con `descripcion`, que viene del cliente: posible path traversal. Además, la subida no valida tipo, tamaño ni contenido de imagen. Revisá también `mkdir 0777`.
  - En `/api/descargar_imagen` (público) el id cifrado lleva la ruta del archivo; el cifrado es AES-CBC con IV fijo, sin autenticación de integridad. Evaluá si se pueden manipular rutas y si hay path traversal en `generar_enlace_imagen`.
  - `existe_registro` busca el hash con `LIKE '%hash'`.
  - `obtener_enlace_inspeccion` pisa el parámetro `$estado` con 1.
  - El TTL se compara como texto.
  - El estado del link se actualiza solo con `carga_imagenes`, comparado contra el string `'false'`.
  - `Rest.php` desactiva la verificación SSL (`CURLOPT_SSL_VERIFYPEER/HOST = 0`), tiene `CURLOPT_TIMEOUT => 0` (sin límite de tiempo) y hace `echo` de errores.
  - JWT con `JWT_TTL` de ~56 días; el token viaja en la URL de redirección (`hash2`).
  - Rate limiting comentado (`RateLimitListener`); `/solicitar_datos` fuera de `/api` y sin límite.
  - `.env` está versionado en git: verificá si contiene secretos reales de producción y, si es así, recomendá rotarlos.
  - Logs con el payload completo y el teléfono; mensajes de error con detalles internos.
  - CORS: revisar la configuración de producción.
  - `/api/obtener_preguntas` duplica el código de descarga de imagen (código muerto o mal conectado).
  - Frontend: dependencias con vulnerabilidades (`npm audit`), falta de cabeceras de seguridad (CSP, etc.), datos sensibles en la URL, `user-scalable=no`.

### Fase 2 — Conectar el frontend al backend real

- La app arranca leyendo el `id` del link (y lo que mande la redirección) y llama a `/solicitar_datos`.
- Pantallas para link inválido, vencido o ya usado.
- Las tomas se arman desde las etapas que devuelve el backend, en lugar de `tomas.ts` fijo. Mapeá imagen de guía, título e instrucción; definí qué tomas requieren vehículo y cuáles patente, con un mapeo configurable si el backend no lo informa.
- Las preguntas se arman dinámicamente desde `preguntas` (texto libre u opciones).
- Sacá póliza y patente del formulario: no las pide el asegurado.
- Envío a `/api/grabar_inspeccion` con el contrato real, incluido el formato base64 de las imágenes, salvo que en la fase 4 cambiemos el backend; en ese caso dejalo preparado para ambos.
- `environment` de desarrollo y de producción con `baseURL` real; proxy de `ng serve` para desarrollo.
- E2E simulando el backend con las respuestas reales documentadas en la fase 0.

### Fase 3 — Resistencia a cortes en el frontend

- Guardado en IndexedDB (datos, estado y fotos como Blob) asociado al id del link. Al reabrir el link, retoma donde estaba. Se borra al confirmarse el envío. Versioná el esquema de lo guardado.
- Precarga del detector apenas se abre el link.
- Reintentos con espera creciente; aviso de "Sin conexión"; mensaje claro de qué hacer si no hay señal ("no cierres la página; si la cerrás, volvé a abrir el link").
- Sin service worker ni PWA instalable (es de un solo uso).
- E2E: cortar la red a mitad del flujo, recargar la página y verificar que se retoma y que no se duplica nada.

### Fase 4 — Backend: recepción foto por foto, estados e idempotencia

- Endpoints nuevos: subir una foto suelta (identificada por link y toma, con id generado por el cliente) y "confirmar inspección". Los dos idempotentes: un reintento de algo ya recibido responde OK y no duplica.
- La autorización sale del link o token, nunca de `inspeccion`/`rama` enviados por el cliente.
- Tablas o columnas para estado por inspección (RECIBIDA, VALIDANDO, OBSERVADA, APROBADA, ESCALADA) y por foto (PENDIENTE, APROBADA, OBJETADA + motivo), contador de intentos y origen de la foto (app, email, etc.).
- Envío a GLM asincrónico con Symfony Messenger, con reintentos y sin duplicar. Indicá cómo correr el worker en Windows/XAMPP (servicio o tarea programada).
- Validación de archivos: tipo real, tamaño máximo, re-encodeo y nombres generados por el servidor.
- El frontend pasa a subir cada foto apenas se acepta y a confirmar al final.
- PHPUnit + E2E del flujo completo.

### Fase 5 — Validación en el servidor

- **Calidad:** iluminación y nitidez, con los mismos criterios que el celular, pero calibrables por configuración.
- **Detección del vehículo** en las tomas que lo requieren.
- **Patente:** lectura en el servidor y comparación con la patente de GLM para esa inspección.
- Resultado por foto (aprobada u objetada con motivo legible para el asegurado) y por inspección. Si todo está aprobado, se envía a GLM.
- Implementación según la decisión de infraestructura. Dejá los umbrales en configuración y un set de fotos de prueba (buenas, oscuras, movidas, sin auto, patente distinta) con tests.

### Fase 6 — Ciclo de objeción, WhatsApp y escalamiento

- Si hay fotos objetadas: WhatsApp al asegurado con el motivo y un link de corrección que solo permite reenviar esas fotos, con vencimiento propio.
- El frontend tiene un "modo corrección" que muestra solo las tomas objetadas con su motivo.
- Revalidación; máximo 3 intentos. Después del tercero fallido: estado ESCALADA y aviso al productor y a la compañía por el canal que definamos.
- Servicio de mensajería detrás de una interfaz, con implementación de prueba que no envía nada real.
- Registro de cada mensaje enviado y su resultado.

### Fase 7 — Canales alternativos (análisis + prototipo)

- Evaluá y documentá opciones para recibir fotos por email (casilla leída por un comando programado, como `EliminarArchivosAntiguos`) o por script, identificando la inspección por un código.
- Todo entra a la misma tabla de recepción y pasa por la misma validación, marcando el origen. Detallá los riesgos antifraude (sin fecha de captura confiable ni GPS, posibles fotos viejas).
- Prototipo solo si lo apruebo después del análisis.

### Fase 8 — Compatibilidad Android/iOS (transversal + pasada final)

- **Matriz:** iPhone SE, iPhone reciente con notch o isla, Samsung serie A, Android de gama baja (2–3 GB RAM, Android 9–10), Motorola G. Navegadores: Safari, Chrome, Samsung Internet y el navegador interno de WhatsApp (por ahí llega el link), además de Instagram y Facebook.
- **Revisar:**
  - `100vh` en iOS (usar `dvh`/`svh`) y zonas seguras (`env(safe-area-inset-*)`).
  - 320 px de ancho, horizontal y vertical, teclado tapando campos, texto agrandado por accesibilidad.
  - Inputs con fuente ≥ 16 px (en iOS, si es menor, hace zoom al enfocar).
  - `getUserMedia` en navegadores internos y cámara trasera; instrucciones para reactivar permisos en cada sistema.
  - No depender de Fullscreen API ni de `screen.orientation.lock`.
  - Rendimiento del detector en gama baja (backend WebGL o alternativa) y memoria.
  - Botón "atrás" de Android sin perder progreso, `overscroll-behavior` contra el deslizar para recargar, rotación a mitad de la toma, volver desde una llamada.
  - Cargar la fuente Roboto (hoy se referencia pero no se carga).
- **Entregable:** capturas automáticas con Playwright en los tamaños y dispositivos emulados, una checklist para probar en dispositivos reales (o BrowserStack/LambdaTest) y las correcciones.

## Al terminar cada fase

Actualizá `docs/plan.md` en el frontend con el avance, las decisiones tomadas y lo pendiente, y frená para el punto de control.

Empezá por la fase 0.
