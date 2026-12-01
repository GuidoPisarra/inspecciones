# Plan de trabajo: autoinspección desde el celular

Seguimiento por fases. Cada fase termina en un punto de control; no se avanza sin OK.

| Fase | Estado |
|---|---|
| 0. Preparación y diagnóstico | Terminada |
| 1. Revisión de seguridad | Terminada (las correcciones pasan a la fase 9) |
| 2. Conectar el frontend al backend real | Terminada (OK del usuario 2026-11-19; pruebas integradas a cargo del usuario) |
| 3. Resistencia a cortes | Terminada (OK del usuario 2026-11-20) |
| 4. Backend: foto por foto, estados, idempotencia | **Terminada, esperando OK** |
| 5. Validación en el servidor | Pendiente |
| 6. Objeción, WhatsApp y escalamiento | Pendiente |
| 7. Canales alternativos (análisis) | Pendiente |
| 8. Compatibilidad Android/iOS | Pendiente (transversal) |
| 9. Correcciones de seguridad (hallazgos de la fase 1) | Pendiente |
| 10. Servicio de validación en Python (vehículo y patente) | **Recordatorio**: a definir con el usuario (ver al final) |

---

## Fase 0: preparación y diagnóstico (2026-11-19)

### Ramas

| Repo | Rama | Base | Commit |
|---|---|---|---|
| Frontend `C:\Proyectos\inspecciones` | `feature/autoinspeccion` | `main` (`b8fa1e5`) | `642db67`: estado actual del flujo, que estaba sin commitear |
| Backend `C:\xampp\htdocs\app_inspecciones_back` | `feature/autoinspeccion` | `main` (`bc67504`) | sin cambios todavía |

Quedaron fuera del commit, sin trackear: `Claude outputs/` (el prompt) y `.vscode/settings.json` (colores de Peacock, configuración personal).

### Dependencias

- Frontend: faltaba `tesseract.js@^7` en `node_modules`; se corrió `npm install`. Node 22.22.2 y npm 12.0.2.
- Backend: `vendor/` ya estaba instalado; no hizo falta `composer install`. PHP 8.2.12 (XAMPP) y Composer 2.6.6.

### Builds y tests

| Qué | Resultado |
|---|---|
| `ng build` (producción) | OK. Inicial 1,69 MB (371 kB transferidos). Solo advertencias de módulos CommonJS (coco-ssd, tesseract.js y dependencias de tfjs) |
| `ng test` (Karma, ChromeHeadless) | **7 de 9 fallan.** Son los specs generados por defecto, que no proveen `Store`, `ActivatedRoute` ni declaran `app-confirmacion`. No hay tests de reducers, effects ni servicios |
| `npm audit` | 83 vulnerabilidades (5 críticas, 38 altas), casi todas en herramientas de desarrollo. **En producción (`--omit=dev`): 12** (5 altas en `@angular/*` ≤ 19.2.25 y `form-data`). Se analizan en la fase 1 |
| E2E | No existen. Playwright no está instalado |
| Backend `php -l` en `src/` | Sin errores |
| `lint:container`, `lint:yaml`, `lint:twig` | OK |
| `debug:router` | 9 rutas, coinciden con lo documentado |
| PHPUnit | **No existe**: no hay `tests/`, ni `phpunit.xml`, ni la dependencia instalada |

### Contrato

Documentado en [contrato-api.md](contrato-api.md). Lo más importante para las próximas fases:

1. **El frontend viejo (`public/js`) hoy no completa el circuito contra este backend:**
   - `/index` ya no renderiza la plantilla con las etapas: redirige a `URL_REDIRECCION_FRONT` (el render quedó comentado).
   - `/solicitar_datos` solo acepta JSON, y el frontend viejo manda `FormData` → `TypeError` (verificado aislando `InputBag::replace`).
   - `/api/grabar_inspeccion` exige `carga_imagenes`, que el frontend viejo no manda → `TypeError` (verificado con el Form Type aislado).
   - Manda `observaciones` en lugar de `observacion`, así que el campo se pierde.

   Todo indica que el frontend que se usa de verdad es otro: el que escucha en `localhost:8100/home`, que es el puerto típico de Ionic. **Hay que confirmarlo.**
2. Los errores siempre son 500, y varios caminos devuelven HTML en lugar de JSON.
3. El TTL del link solo se controla al grabar. `/index` y `/solicitar_datos` no distinguen un link vencido.
4. Un link ya usado en `/solicitar_datos` da 500 HTML, porque el controlador no devuelve respuesta.
5. El JWT `hash2` vence a la hora (TTL por defecto de lexik; `JWT_TTL` no se usa) y ningún endpoint lo valida.
6. `grabar_inspeccion` no es idempotente ni transaccional, no revisa la respuesta de GLM y puede devolver 200 aunque GLM falle.
7. La foto tiene que viajar como dataURL en texto dentro de un `File` con MIME `image/jpeg` o `image/png`.

### Decisiones o datos que necesito

1. ¿Qué frontend recibe hoy la redirección en producción (`URL_REDIRECCION_FRONT`)? ¿Hay una app Ionic además de `public/js`? **Respondida (2026-11-19):** todo el frontend se hace en este repo Angular. Es el que recibe la redirección y reemplaza a `public/js`.
2. ~~Export de `LPS_Inspecciones_datos`~~ **Recibido** el 2026-11-19 (captura con las 11 filas).
3. ¿Hay entorno de pruebas de GLM o hay que simularlo siempre? Por ahora, siempre doble de prueba. **(abierta)**
4. ~~PHPUnit~~ **Agregado** en la fase 2 (aprobado junto con el cambio de `/solicitar_datos`).

---

## Fase 1: revisión de seguridad (2026-11-19)

Informe completo en [revision-seguridad.md](revision-seguridad.md). **No se corrigió nada.**

- **24 hallazgos:** 3 críticos, 4 altos, 10 medios y 7 bajos.
- **Críticos:**
  - S-01: la raíz del backend se sirve por web (verificado en local; falta verificar producción).
  - S-02: la subida permite escribir `.php` y corromper rutas arbitrarias.
  - S-03: *padding oracle* + traversal en `/api/descargar_imagen`, que permite leer `.env` o la clave JWT sin conocer la clave de cifrado (demostrado con una prueba local con clave propia).
- **Altos:**
  - S-04: `grabar_inspeccion` público, con inspección y rama del cliente.
  - S-05: `Rest.php` sin verificación SSL ni timeout.
  - S-06: `.env` versionado.
  - S-07: el `hash2` podría autenticar como administrador según `USER`.
- **Pistas de la consigna que no se confirmaron como estaban planteadas:**
  - El JWT vence a la **hora**, no a los ~56 días: `JWT_TTL` no se usa.
  - `move()` de Symfony sí recorta la ruta; el traversal está en el `file_get_contents`/`file_put_contents` posterior.
  - La comparación del TTL como texto funciona con los formatos habituales de SQL Server y solo falla con `Nov 19 2026 03:40PM`.
- **Hallazgos que no estaban en la consigna:**
  - El *padding oracle* (S-03).
  - El `FirePHPHandler` que expone logs en cabeceras (S-09).
  - El control "ya fue utilizado", que nunca se dispara (S-10).
  - La falta de `login_throttling` (S-08).
  - `composer audit` con avisos en Symfony 5.4 < 5.4.56 (S-14).
- **Cómo se verificó:** lectura de código, pruebas PHP aisladas (sin kernel ni base), códigos HTTP del Apache local sobre archivos no secretos, `composer audit` y `npm audit`. **No se leyó `.env`.** Los puntos que dependen de sus valores quedaron como "a verificar", con instrucciones al final del informe.

### Necesito de vos (fase 1)

1. ~~Priorizar~~ **Decidido (2026-11-19):** las correcciones se hacen en una fase 9 nueva, después de la 8. Algunas se resuelven antes, como parte de la fase 4 (S-04, S-10, S-11, S-19, S-20).
2. Las 7 verificaciones de la sección final del informe: producción expuesta, valores de `.env`, `USER`, `APP_ENV`, URL de GLM, CORS y ubicación de `FILES_BASE`/`LOGS`.

---

## Fase 2: conectar el frontend al backend real (2026-11-19)

### Decisiones

- **Etapas:** se armaron con el export de `LPS_Inspecciones_datos` que pasó el usuario.
  - Rama 4, en orden: Lateral izquierdo, Lateral derecho, Trasera, Frente y Parabrisas interior (solo si la cobertura lo requiere).
  - Las filas con `Rama = -1` (Rueda, Rueda auxilio, Tablero, Oblea VTV) se tratan como deshabilitadas.
  - La columna `puntosIndicadorCaptura` existe en la tabla, pero el backend no la devuelve.
- **Links inválido, usado y vencido:** cambio chico en el backend. `/solicitar_datos` responde JSON con un código y controla el TTL. Solo código PHP, sin cambios en la base; PHPUnit con repositorios simulados.
- **URLs de producción:** placeholders documentados en `environment.prod.ts`. En desarrollo, proxy de `ng serve`.
- **OCR en el celular:** se saca del flujo y no se descarga Tesseract. La patente la valida el servidor (fase 5).
- **Pruebas:** nunca contra el backend local real, porque se conecta a la base de `.env`. Siempre con el backend simulado (Playwright `page.route` y unitarios con dobles de prueba).

### Qué cambió

**Backend** (`app_inspecciones_back`, sin commitear):

- `/solicitar_datos` responde siempre JSON, con `datos.codigo`:
  - `LINK_INVALIDO` (400/404);
  - `LINK_USADO` (410);
  - `LINK_VENCIDO` (410, ahora controla `TTL_ENLACE`);
  - `ERROR` (500).
  - El éxito no cambió. Detalle en `contrato-api.md`, 2.4.
- Archivos: `EnlaceService::evaluar_enlace`, `EnlaceRepository::obtener_estado_enlace` (solo un `SELECT Estado, Fecha_creacion`; **no se ejecutó contra ninguna base**), `IndexController::solicitar_datos`, `BaseController::request_to_json` (tolera cuerpos que no son JSON) y `ComienzoDTO` (`telefono` opcional).
- Compatibilidad con el frontend viejo: mejora. `/solicitar_datos` ahora acepta su `FormData` y le responde JSON. `/index` y `/api/grabar_inspeccion` no se tocaron.
- PHPUnit 9.6 + `symfony/phpunit-bridge` + `symfony/browser-kit` como dependencias de desarrollo.
  - `.env.test` con valores ficticios: `BD_COM=sqlite::memory:` y GLM apuntando a un puerto local cerrado, para que ningún test pueda llegar a la base ni a GLM.
  - En `services.yaml`, `EnlaceService` es público **solo en el entorno de test**.

**Frontend:**

- **Link:**
  - La app lee `?id=` (en cualquier ruta; `/home?id=…` también funciona) y llama a `/solicitar_datos`.
  - Saca el link de la barra de direcciones y lo guarda en `sessionStorage` para sobrevivir a una recarga (en la fase 3 pasa a IndexedDB).
  - Ignora `lps`, `inspeccion` y `hash2`.
- **Pantallas de error:** link inválido, ya usado, vencido, sin conexión (con "Reintentar") y error del servidor.
- **Tomas:** salen de las etapas del backend (`capturaFoto = 1`, en orden de `posicion`), con un mapeo configurable por `boton` en `camera-capture/models/tomas.ts`.
  - El mapeo define el título corto, la instrucción y si la toma requiere vehículo.
  - Una etapa nueva funciona sin tocar el código: usa su título y descripción, sin validar vehículo.
  - Las guías del backend se copiaron a `src/assets/images/etapas/`.
  - Las etapas con "VTV" en el título solo se piden si la pregunta 006 es "SI".
- **Preguntas:** dinámicas desde `preguntas`, con textos propios por id en `CONFIG_PREGUNTAS` (`core/models/inspeccion.ts`).
  - Tipos: kilometraje numérico, VTV con botones SI/NO y carta de daño con máximo de 250 caracteres.
  - Se sacaron póliza y patente.
- **Envío:**
  - Un solo `POST /api/grabar_inspeccion` con el contrato real: fotos como dataURL en texto, `descripcion` = título de la etapa y `carga_imagenes=true`.
  - Muestra la barra de progreso de la subida y avisa si se intenta cerrar la página mientras envía.
  - Si un envío se corta y el reintento responde "No se encontró enlace", se toma como recibido: es probable que el primero haya llegado. Se muestra así al asegurado.
- **OCR eliminado:** se sacaron `tesseract.js` y `patente-ocr.service.ts`.
- **Environments:**
  - `environment.ts` (desarrollo): `baseURL: '/backend'`, con `proxy.conf.json` hacia `http://localhost/app_inspecciones_back/public`.
  - `environment.prod.ts`: **placeholder `https://COMPLETAR-URL-DEL-BACKEND`**.
  - Configuración `ng serve --configuration e2e` sin proxy, para las pruebas.
- **Otros:** se quitó `withFetch()` de `HttpClient`, porque `fetch` no informa el progreso de subida.

### Cómo se probó

| Qué | Resultado |
|---|---|
| Backend PHPUnit | **15 tests OK**: `evaluar_enlace` con todos los casos y formatos de fecha; `/solicitar_datos` con `EnlaceService` simulado (códigos HTTP, JSON siempre, sin filtrar detalles internos) |
| Backend `lint:container` (prod), `lint:yaml`, `php -l` | OK |
| `ng build` producción | OK (inicial 1,69 MB / 369 kB transferidos) |
| `ng test` | **57 tests OK**: mapeo de tomas y preguntas, errores, servicio de API (multipart con dataURL), reducers, effects (incluido el caso de envío dudoso) y componentes. Se arreglaron los 7 specs que fallaban en la fase 0 |
| Playwright | **16 tests OK**: redirección con `/home?id=`; link inválido, usado, vencido y sin conexión con reintento; recarga; flujo completo verificando el multipart; corte durante el envío; link vencido al enviar; capturas en 320×568, 390×844 y 844×390 sin scroll horizontal |

Comandos:

- Front: `npm test -- --watch=false --browsers=ChromeHeadless` y `npm run e2e` (levanta `ng serve --configuration e2e` en el puerto 4300).
- Back: `php vendor/bin/phpunit`.
- Las capturas quedan en `e2e/resultados/capturas/` (ignorado en git).

### Pendiente de la fase 2

- **URL de producción** del front y del back: completar `environment.prod.ts` y `URL_REDIRECCION_FRONT` (y `CORS_ALLOW_ORIGIN`) en el backend.
- **Prueba integrada con el backend real:** la tenés que hacer vos, o necesito una base de desarrollo que no sea la compartida. Con `npm start` el proxy apunta al XAMPP local, que usa la base de su `.env`.
- **`info_fraude`, `direccion`, `localidad` y `provincia`** se mandan vacíos. Calidad, detección y precisión del GPS no viajan al backend: se definen en las fases 4 y 5.
- **Valor de las respuestas con opciones:** se manda el texto (como el frontend viejo). Para VTV, texto y clave coinciden. Si se reactivan preguntas con claves numéricas, hay que confirmar con GLM qué espera.
- **"Lateral izquierdo/derecho"** usan las guías `delantera-izq/der` (vista 3/4 delantera), igual que el frontend viejo.

## Fase 3: resistencia a cortes (2026-11-19)

### Qué cambió (solo frontend)

- **Guardado en el celular (IndexedDB)**, en `core/services/persistencia.service.ts`.
  - Base `lps-inspecciones` con dos almacenes:
    - `inspecciones`: por hash del link, con la copia de `/solicitar_datos`, las respuestas, `huboCorte` y `envioEnCurso`.
    - `fotos`: Blob y datos de la foto, con índice por hash. Si el navegador no guarda Blobs en IndexedDB (Safari viejo), se guardan los bytes.
  - Esquema versionado (`ESQUEMA_DATOS = 1`): lo guardado con otra versión se descarta.
  - Si IndexedDB no está disponible (algunos modos privados), la app sigue funcionando sin guardar.
  - Se borra todo al confirmarse el envío y cuando el backend dice que el link es inválido, ya usado o vencido. Lo que no se toca en 7 días se purga.
- **Retomar** (`core/store/inspeccion/persistencia.effects.ts`):
  - Al abrir o reabrir el link se restaura lo guardado.
  - El inicio muestra "Ya habías empezado esta inspección: tenés X de N fotos" y "Continuar donde lo dejaste", que lleva al formulario, a la cámara (en la primera foto que falta) o a la revisión.
  - Cada cambio se guarda en orden (respuestas, fotos agregadas, borradas o limpiadas, y estado del envío).
- **Sin señal al abrir:** si `/solicitar_datos` no responde y el link ya se había abierto en ese celular, se sigue con la copia guardada, con un aviso.
- **Reintentos con espera creciente** (1 s, 2 s, 4 s; `core/utils/reintentos.ts`):
  - `/solicitar_datos` reintenta ante cortes o errores 5xx. Un rechazo del link no se reintenta.
  - El envío reintenta solo si se cortó la conexión y vuelve a intentar cada vez que vuelve la señal (evento `online`).
  - Un envío manual reinicia la cuenta.
  - Si la página se cerró durante un envío, al volver se trata como corte: si el backend responde "No se encontró enlace", se da por recibida.
- **Aviso "Sin conexión"**, global (`shared/aviso-conexion`): "Podés seguir: todo queda guardado en el celular. Si cerrás la página, volvé a abrir el link."
  - Queda arriba sin tapar el contenido.
  - El mensaje de envío cortado explica que se reintenta solo.
- **Precarga del detector** apenas se abre el link, sin esperar a que el backend responda.
- **Sin service worker ni PWA**, como pedía la consigna.
- **E2E aislados del backend real:**
  - Nuevo `environment.e2e.ts` (`baseURL: '/backend'`) con configuración de build `e2e`, independiente de `environment.ts`.
  - `backend-simulado.ts` corta cualquier pedido que no vaya al `ng serve` de pruebas, incluido el Apache local.

### Incidente durante las pruebas

`environment.ts` (desarrollo) pasó a apuntar a `http://localhost/app_inspecciones/public`. Como los E2E usaban esa configuración, una corrida mandó unos 80 `POST /app_inspecciones/public/solicitar_datos` al Apache local, con un hash inventado.

- Con ese hash el backend falla al descifrarlo antes de cualquier consulta, y la conexión a la base solo se abre al consultar.
- No se llegó a `grabar_inspeccion`.
- Puede haber líneas en el `app.log` de esa instalación.
- Se corrigió con el environment propio de E2E y el bloqueo por origen.

### Cómo se probó

| Qué | Resultado |
|---|---|
| `ng build` producción | OK (inicial 1,70 MB / 372 kB transferidos) |
| `ng test` | **87 OK** (+30): servicio de persistencia contra IndexedDB real de Chrome, effects de persistencia, reintentos del servicio (con tiempos simulados), effects de reintento automático y vuelta de conexión, reducer (restaurar, contador) e inicio (continuar al paso correcto, precarga del detector) |
| Playwright | **26 OK** (+10), detallados abajo |

Escenarios E2E nuevos:

- Corte de red a mitad de las fotos, fotos sin señal, recarga, retomar, enviar: un solo envío con exactamente 5 fotos sin repetir, y IndexedDB vacía al terminar.
- Cerrar la página y reabrir el link en otra pestaña: retoma en la foto que faltaba.
- Reabrir sin señal: usa la copia guardada después de 3 reintentos.
- Envío cortado que se reintenta solo.
- Página cerrada durante un envío cortado: al volver se da por recibida.
- Link usado: descarta lo guardado.
- Capturas del aviso "Sin conexión" y de "Continuar donde lo dejaste" en 320×568, 390×844 y 844×390.

### Pendiente de la fase 3

- **Duplicados en GLM:** los reintentos (automáticos o manuales) reenvían la inspección completa. Si un intento llegó a GLM pero el backend no alcanzó a cerrar el link, el reintento la manda de nuevo. Se resuelve con la idempotencia de la fase 4.
- **Retomar sin señal en un celular donde nunca se abrió el link:** no se puede, porque no hay copia guardada. Se muestra "No hay conexión" con "Reintentar".
- **Navegadores internos** (WhatsApp, Instagram) que borran el almacenamiento al cerrarse: si pasa, se pierde el avance. Se verifica en la fase 8.
- **Desarrollo con la URL directa del backend:** con `environment.ts` apuntando a `http://localhost/app_inspecciones/public`, el backend tiene que permitir el origen de `ng serve` en `CORS_ALLOW_ORIGIN`. Con esa configuración no se usa `proxy.conf.json`.

## Fase 4: recepción foto por foto, estados e idempotencia (2026-11-20)

### Decisiones

- **Sin cambios en la base.** Las tablas existentes no alcanzan: `LPS_Inspecciones_enlace.Estado` es `bit` y no hay tabla por foto. Escribir en las tablas de GLM (`InspecNov`, `InspecNovImg`, `InspecNovPre`) no corresponde, porque las alimenta el web service de GLM. El estado de la app va **en disco, junto a las fotos** (`FILES_BASE/<inspección>/estado.json`), detrás de una interfaz. Si más adelante se quiere en SQL Server, se implementa la interfaz y se pasa el script.
- **Cola hacia GLM sin Messenger:** sin tabla, Messenger no tiene dónde guardar la cola. En su lugar hay un **comando programado** (`enviar_inspecciones_glm`), como el `eliminar_archivos_antiguos` que ya existe.
- **Catálogo de estados de GLM** (`EstInspecNov`): vacío = PENDIENTE, `A` ANULADA, `B` APROBADA, `E` ENVIADA, `I` INSPECCIONADA, `R` RECHAZADA. La patente está en `InspecNov.InsNPat` y el motivo de rechazo en `InsMotRech`. Se usan en las fases 5 y 6.
- **A verificar con GLM:** `InspecNovPre.InsN1RDRRta` es numérico; hoy se manda el texto de la opción ("SI"/"NO").

### Qué cambió

**Backend** (sin commitear):

- **Endpoints nuevos:** `POST /recepcion/foto`, `POST /recepcion/confirmar` y `POST /recepcion/estado`. Detalle en [contrato-api.md](contrato-api.md), sección 2.9.
  - Autorización por el hash del link: inspección y rama nunca del cliente. Resuelve S-04 para el flujo nuevo.
  - Idempotentes: mismo `foto_id` o confirmación repetida → OK sin duplicar.
  - Validación real del archivo (tipo, tamaño, dimensiones), re-encodeo a JPEG y nombre generado por el servidor. Resuelve S-02 y S-11 para el flujo nuevo.
- **Estado por inspección y por foto** en `estado.json` (estados RECIBIDA…ESCALADA y PENDIENTE/APROBADA/OBJETADA, intentos, origen), con bloqueo y escritura atómica.
- **Envío a GLM asincrónico:** comando `enviar_inspecciones_glm`, con reintentos (1 min → 6 h, 8 intentos) y sin reenviar lo ya enviado. Mismo JSON y mismos `UPDATE` que el endpoint viejo.
- `Rest::enviar_inspeccion_glm`: método nuevo con timeouts que detecta errores. El método viejo no cambió.
- **`/api/grabar_inspeccion` no se tocó:** sigue funcionando igual.
- Parámetros de configuración en `config/services.yaml` (`recepcion.foto_max_bytes`, `foto_max_lado`, `foto_max_pixeles`).

**Frontend:**

- **Modo `por-foto`** (nuevo `envio` en los environments):
  - Cada foto se sube **apenas se acepta**, mientras el asegurado saca las demás.
  - Las que fallan se reintentan con espera creciente y cuando vuelve la conexión.
  - Al enviar se suben las que falten y se confirma. La barra de progreso cuenta fotos y confirmación.
  - Al retomar se vuelven a mandar (el servidor descarta las que ya tiene).
- **La revisión muestra el estado de subida de cada foto:** esperando, subiendo, subida o "No se pudo subir". Si el servidor rechaza una foto, se pide repetirla.
- **Modo `completo`:** envía todo a `/api/grabar_inspeccion` como en la fase 2. Queda disponible cambiando `envio` en el environment.
- **La foto viaja como JPEG binario** en el modo nuevo. En el viejo sigue como dataURL.
- **Agregué `envio` a tus `environment.ts` y `environment.prod.ts`.** No toqué las URLs.

### Cómo se probó

| Qué | Resultado |
|---|---|
| Backend PHPUnit | **56 tests OK** (+41), detallados abajo |
| `lint:container` (prod), `lint:yaml`, `php -l` | OK |
| `ng build` producción | OK |
| `ng test` | **104 OK** (+17): subida (al aceptar, sin duplicar en paralelo, al retomar, al volver la conexión), envío por foto (sube faltantes, se corta, link vencido), API nueva (binario, reintentos, rechazo), códigos de error y reducer de subidas |
| Playwright | **27 OK** (2 corridas seguidas), detallados abajo |

Tests de backend nuevos:

- Validación de imágenes, incluidos un `.php` con extensión `.jpg`, un dataURL, demasiados píxeles y un PNG válido.
- Repositorio en disco: atómico, esquema y pendientes.
- Recepción:
  - idempotencia de foto y de confirmación;
  - reemplazo de foto;
  - toma inválida o con path traversal;
  - links que no sirven;
  - faltantes;
  - respuestas inválidas;
  - VTV;
  - foto que deja de corresponder.
- Envío a GLM:
  - mismo formato que el endpoint viejo y orden de las etapas;
  - no reenvía;
  - error con espera;
  - FALLIDO;
  - falla de la base sin llamar a GLM;
  - envío trabado.
- Endpoints con el kernel real y dobles del link y la base.
- **Ningún test se conecta a la base ni a GLM.**

Escenarios E2E:

- Cada foto se sube al aceptarla (JPEG binario y `foto_id` distintos) y se confirma una vez.
- Una foto que falló se sube al enviar.
- Link vencido al confirmar.
- Foto rechazada por el servidor.
- Corte de red y recarga: el servidor queda con exactamente 5 fotos, una por toma.
- Confirmación cortada que se reintenta sola.
- Página cerrada con la confirmación cortada: al volver se completa.

### Cómo poner en marcha el envío a GLM (lo hacés vos)

Tarea programada de Windows cada 1 minuto (ajustar las rutas):

```bat
schtasks /create /tn "LPS - Enviar inspecciones a GLM" /sc minute /mo 1 /ru SYSTEM ^
  /tr "C:\xampp\php\php.exe C:\xampp\htdocs\app_inspecciones_back\bin\console enviar_inspecciones_glm --env=prod"
```

- Para probarlo a mano: `php bin/console enviar_inspecciones_glm`. Lista cada inspección con su resultado.
- **Mientras no esté programado, las inspecciones confirmadas quedan PENDIENTES y no llegan a GLM.**
- Las FALLIDAS aparecen en el log como `GLM: no se pudo enviar la inspección …`. Para reintentarlas, se cambia `envio_glm.estado` a `PENDIENTE` en su `estado.json`.
- **Ojo con `eliminar_archivos_antiguos`:** borra las carpetas viejas y con ellas el `estado.json`. Si una inspección no se pudo enviar en ese plazo, se pierde. Conviene que el plazo de limpieza sea bastante mayor que el de los reintentos (≈ 15 h).

### Pendiente de la fase 4

- **Duplicado en GLM** en un caso límite: proceso cortado justo después de que GLM recibió el envío. GLM no expone un id de idempotencia que yo conozca; si `InsNIdExterno` sirve para eso del lado de GLM, se puede evitar del todo.
- **Respuestas con opciones:** se mandan como texto ("SI"/"NO"), igual que el frontend viejo; `InspecNovPre` las guarda como número. Confirmarlo con GLM.
- `/recepcion/estado` todavía no lo usa el frontend: queda para el modo corrección (fase 6).
- **Producción:** desplegar el backend nuevo antes que el frontend en modo `por-foto`. Si el frontend sale primero, usar `envio: 'completo'`.

## Decisiones tomadas

- Rama de trabajo `feature/autoinspeccion` en los dos repos (creada en la fase 0; queda así).
- No se hace nada con git: los cambios quedan sin commitear para que los commitee el usuario.
- No se toca ninguna base de datos. Todo cambio de base se entrega como script SQL (con su reversión) y lo ejecuta el usuario.
- El único frontend es este repo Angular.
- No se lee `.env` ni las claves, ni siquiera con scripts que no muestren valores.

## Decisiones pendientes (de la consigna)

WhatsApp (proveedor y plantillas), teléfono del asegurado en GLM (la patente ya se sabe: `InspecNov.InsNPat`), plazos del link de corrección, escalamiento y URL del frontend en producción. (OCR en el celular: decidido en la fase 2, se saca. Infraestructura de validación: ver punto 10.)

## Punto 10 (recordatorio): servicio de validación en Python

Pedido del usuario (2026-11-20): dejarlo anotado para definirlo más adelante.

- **Qué haría:** un servicio chico (FastAPI) en el mismo servidor Windows, que el backend Symfony llama por HTTP local con la ruta de la foto. Devuelve si hay vehículo y la patente leída. Corre como servicio de Windows (con NSSM, por ejemplo).
- **Detección de vehículo:** modelos preentrenados en COCO, que ya reconocen auto, camioneta y moto. Opciones: OpenCV DNN o torchvision (licencias permisivas). YOLO de Ultralytics es más preciso, pero su licencia (AGPL) obliga a revisarlo con Legales.
- **Patente:** detección de la zona de la patente más OCR (PaddleOCR o EasyOCR, Apache 2.0). El resultado se compara contra `InspecNov.InsNPat`, aceptando los formatos `AA123BB` y `ABC123`.
- **Recursos:** funciona en CPU, sin placa de video: unos 1-3 s por foto y 2-4 GB de RAM. Alcanza para el volumen de autoinspecciones. Requiere instalar Python 3.11 y sus dependencias en el servidor.
- **A decidir:**
  - si el servidor puede alojarlo (o va en otro equipo);
  - quién lo mantiene;
  - si la patente se valida contra GLM o solo se informa;
  - qué pasa si el servicio está caído (aprobar igual, o dejar la inspección VALIDANDO y reintentar).
- **Sin el servicio,** la fase 5 puede hacer en PHP el control de **calidad** (luz y nitidez, con GD) y dejar vehículo y patente como "no validado".
