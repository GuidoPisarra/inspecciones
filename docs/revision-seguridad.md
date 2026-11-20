# Revisión de seguridad: fase 1

Fecha: 2026-11-19. Alcance: backend `C:\xampp\htdocs\app_inspecciones_back` (rama `feature/autoinspeccion`, igual a `main` `bc67504`) y frontend `C:\Proyectos\inspecciones`.

**No se corrigió nada.** Este documento es para priorizar.

## Cómo se revisó

- Lectura del código de controladores, servicios, repositorios, DTOs, Form Types, configuración de Symfony y del frontend.
- Pruebas aisladas en PHP, sin levantar el kernel y **sin conectarse a ninguna base**:
  - binding del Form Type;
  - comparación `false == 'false'`;
  - parseo de fechas del TTL;
  - prueba de concepto del *padding oracle* con una clave y un IV aleatorios propios (no los del proyecto).
- Pedidos HTTP al Apache **local**, mirando solo el código de estado de archivos no secretos (`composer.json`, `README.md`).
- `composer audit` y `npm audit --omit=dev`.
- **No se leyó `.env` ni `config/jwt/*.pem`.** Los puntos que dependen de sus valores están marcados **[a verificar]**, con instrucciones en la sección final.

Las referencias `archivo:línea` del backend son relativas a su raíz.

## Resumen

| ID | Sev. | Hallazgo | Estado |
|---|---|---|---|
| S-01 | **Crítica** | La raíz del proyecto se sirve por web: `.env`, la clave privada del JWT, logs y fotos descargables | Verificado en local; **[a verificar] en producción** |
| S-02 | **Crítica** | La subida de fotos permite escribir archivos con extensión elegida (`.php`) y escribir o corromper rutas arbitrarias | Verificado por lectura; ejecución remota si S-01 aplica |
| S-03 | **Crítica** | *Padding oracle* en `/api/descargar_imagen` + path traversal: lectura de archivos arbitrarios sin conocer la clave | **Demostrado** con prueba de concepto local |
| S-04 | Alta | `/api/grabar_inspeccion` es público y confía en `inspeccion`/`rama` del cuerpo | Verificado por lectura |
| S-05 | Alta | `Rest.php`: SSL sin verificar, sin timeout, `echo` de errores, respuesta de GLM ignorada | Verificado por lectura |
| S-06 | Alta | `.env` versionado en git | Versionado verificado; **[a verificar]** si tiene secretos reales |
| S-07 | Alta/Baja | El JWT `hash2` viaja en la URL; podría autenticar como administrador según `USER` | **[a verificar]** |
| S-08 | Media | Sin rate limiting ni límite de intentos de login | Verificado |
| S-09 | Media | `FirePHPHandler` manda los logs en cabeceras HTTP a quien los pida | Verificado en `vendor/` |
| S-10 | Media | El link se puede reutilizar indefinidamente con `carga_imagenes` ≠ `"true"` | Verificado |
| S-11 | Media | Subidas sin límite de tamaño, tipo ni cantidad; MIME tomado del cliente | Verificado por lectura |
| S-12 | Media | Logs con datos personales y payload completo | Verificado por lectura |
| S-13 | Media | Errores con detalles internos; posible modo debug en producción | Parcial; **[a verificar]** `APP_ENV` |
| S-14 | Media | Dependencias del backend con avisos de seguridad (Symfony 5.4) | Verificado (`composer audit`) |
| S-15 | Media | Dependencias del frontend con avisos (Angular ≤ 19.2.25) | Verificado (`npm audit`) |
| S-16 | Media | Frontend sin CSP ni cabeceras de seguridad; descarga código y modelos de CDNs de terceros | Verificado por lectura |
| S-17 | Media | Datos sensibles en la URL del frontend (`id`, `inspeccion`, `hash2`) | Verificado por lectura |
| S-18 | Baja | `existe_registro` busca con `LIKE '%hash'` | Verificado por lectura |
| S-19 | Baja | `obtener_enlace_inspeccion` pisa `$estado`; control de "ya utilizado" muerto | Verificado |
| S-20 | Baja | El TTL se compara como texto y solo se controla al grabar | Verificado |
| S-21 | Baja | CORS: métodos de más; origen **[a verificar]** | Parcial |
| S-22 | Baja | `/api/obtener_preguntas` duplica `descargar_imagen` | Verificado |
| S-23 | Baja | `mkdir` con `0777` | Verificado |
| S-24 | Baja | `user-scalable=no` (accesibilidad) | Verificado |

**Orden sugerido** (lo decidís vos):
1. S-01, S-03 y S-02. Mitigación inmediata, aunque sea configuración.
2. S-06 (y rotar secretos si corresponde), S-04 y S-05.
3. El resto, mientras se hacen las fases 2 a 4. Varios (S-04, S-10, S-11, S-19, S-20) se resuelven naturalmente con los endpoints nuevos de la fase 4.

---

## Críticas

### S-01: la raíz del proyecto se sirve por web

- **Dónde:** el proyecto está dentro de `C:\xampp\htdocs\`. La `.htaccess` de la raíz solo desactiva el listado de carpetas (`Options -Indexes`) y protege la propia `.htaccess`. El front controller correcto es `public/`.
- **Verificado en local:** `http://localhost/app_inspecciones_back/composer.json` → **200**, `README.md` → **200**. Por lo tanto, en ese entorno también serían descargables (no los pedí):
  - `/app_inspecciones_back/.env` y `.env.local`;
  - `/config/jwt/private.pem`;
  - `/var/log/app.log`;
  - las fotos en `FILES_BASE` si quedan bajo la raíz del proyecto (el `.gitignore` sugiere `/files`).
- **Escenario:**
  1. Un atacante pide `https://<servidor>/app_inspecciones_back/.env` y obtiene las credenciales de SQL Server (base GLM), `ENCRYPT_KEY`/`ENCRYPT_IV` y `DATOS_CLAIMS` (credenciales del web service de GLM).
  2. Con `private.pem` y `JWT_PASSPHRASE` firma tokens de administrador.
  3. Con `app.log` obtiene los payloads de las inspecciones.
  4. Con la clave de cifrado arma links válidos para cualquier inspección y descarga fotos.
- **Corrección:**
  - Que el `DocumentRoot` (o el `Alias`) de Apache apunte a `public/` y nada más.
  - Si no se puede ya: `.htaccess` en la raíz con `Require all denied` y reglas que solo dejen pasar `public/`.
  - Sacar `FILES_BASE` y `LOGS` fuera de cualquier carpeta publicada.
- **[a verificar en producción]:** cómo está publicado el backend en el servidor real. Prueba segura: pedir `composer.json`. Si da 200, el resto también está expuesto.

### S-02: escritura de archivos con extensión y ruta controladas por el cliente

- **Dónde:** `src/Service/GrabarService.php:99-124`.

  ```php
  $nombre = $this->generar_nombre_archivo($imagen->getDescripcion());   // solo reemplaza espacios
  $ext = $imagen->getFile()->getClientOriginalExtension();               // extensión que manda el cliente
  $archivo_imagen->move($carpeta_destino, $nombre_archivo);              // Symfony recorta la ruta (basename)
  $base64String = file_get_contents($carpeta_destino . '/' . $nombre_archivo);  // ruta SIN recortar
  file_put_contents($ruta_completa, $binaryData);                        // ruta SIN recortar
  ```

- **Qué pasa:**
  1. **Archivo ejecutable.** Con `descripcion = "x"` y un archivo llamado `a.php` cuyo contenido es `data:image/png;base64,<base64 de código PHP>`, el servidor guarda `FILES_BASE/<inspeccion>/x.php` con el **código PHP decodificado**. Si esa carpeta se sirve por web (S-01), es **ejecución remota de código**. Después falla la compresión (GD no abre el archivo) y el pedido da 500, pero el archivo ya quedó escrito.
  2. **Path traversal.** `move()` es seguro (`File::getName()` se queda con el último segmento), pero `file_get_contents` y `file_put_contents` usan la `descripcion` cruda. Con `descripcion = "..\..\public\index"` y archivo `x.php`, el servidor lee `public/index.php`, le aplica `base64_decode` y **lo sobrescribe con basura**. Así se puede romper o vaciar cualquier archivo que el usuario de Apache pueda escribir (`public/index.php`, `.htaccess`, etc.): denegación de servicio.
- **Requisito del atacante:** un número de inspección con link activo (ver S-04: es público y los números son predecibles).
- **Corrección:**
  - Nombre generado por el servidor (UUID o id de toma), nunca a partir de `descripcion`.
  - Extensión fija `.jpg`.
  - Validar el contenido real (ver S-11).
  - Re-encodear con GD o Imagick y descartar el original.
  - Comprobar con `realpath` que el destino queda dentro de `FILES_BASE`.
  - Carpeta de fotos fuera de la raíz web y sin ejecución de PHP.

### S-03: *padding oracle* en `/api/descargar_imagen` + path traversal

- **Dónde:**
  - `src/Service/EncryptDecrypt.php:16-30`: AES-128-CBC, IV fijo, sin MAC.
  - `src/Service/EnlaceService.php:104-121`: arma la ruta con las partes descifradas.
  - `src/Controller/EnlaceController.php:67-93`: mensajes de error distintos según la causa.
- **Qué pasa:**
  - Si el *padding* es inválido, `openssl_decrypt` devuelve `false`, hay `TypeError` y la respuesta es *"Ocurrió un error procesando la solicitud"*.
  - Si el *padding* es válido pero no hay 4 partes, la respuesta es *"El hash para la imagen es incorrecto."*.

  Esa diferencia es un **oráculo de padding**. El endpoint es público y no tiene límite de pedidos (S-08). Además, la ruta del archivo es `FILES_BASE + partes[0] + '\zip\' + partes[3]`, sin limpiar nada.
- **Prueba de concepto (local, clave e IV aleatorios propios):**
  1. A partir del link propio, cuya inspección y rama conoce el atacante porque vienen en la URL de redirección, **recupera el IV fijo**.
  2. **Cifra un texto elegido**, `..,4,20261119,..\..\..\.env`, con **~6.900 consultas** al oráculo.

  Solo el primer bloque queda como basura. Hacer que también sea imprimible lleva unos pocos intentos más.
- **Escenario:** un asegurado cualquiera (o quien vea un link) arma un `id` que descifra a `basura..,4,x,..\..\..\..\.env` y descarga `.env` o `config\jwt\private.pem` desde `/api/descargar_imagen`, **aunque S-01 esté corregido**. Con el mismo método puede forjar links (`inspeccion,rama`) para cualquier inspección.
- **Agravantes:**
  - El cifrado es determinístico: el mismo texto da siempre el mismo hash.
  - Los links de las fotos y los de inspección usan la misma clave.
- **Corrección:**
  - Reemplazar los ids cifrados por **tokens aleatorios opacos** (128 bits o más) guardados en una tabla, con vencimiento. Es lo más simple y robusto.
  - Si se necesita cifrar: `sodium_crypto_secretbox` o AES-256-GCM con nonce aleatorio, que autentican.
  - Validar el nombre del archivo con una lista blanca (`^[A-Za-z0-9_-]+\.jpg$`) y comprobar con `realpath` que queda dentro de `FILES_BASE`.
  - Un único mensaje de error para todos los fallos.
  - Rate limiting (S-08).
  - Al cambiar el esquema hay que coordinar con GLM: los links ya emitidos dejarían de funcionar.

---

## Altas

### S-04: `/api/grabar_inspeccion` es público y confía en el cliente

- **Dónde:** `config/packages/security.yaml:27` (`PUBLIC_ACCESS`), `src/Controller/GrabarController.php:39-54`, `src/Service/GrabarService.php:40`.
- **Qué pasa:** la inspección y la rama salen del cuerpo del pedido. No se pide el hash del link ni el JWT `hash2`. Alcanza con que exista una fila activa (`Estado = 1`) de menos de `TTL_ENLACE` para esa inspección y rama.
- **Escenario:** el asegurado ve `inspeccion=1234567` en su URL de redirección. Prueba con `1234560…1234599` y rama 4, mandando fotos de otro vehículo o basura a las inspecciones ajenas que estén activas. Efectos:
  - fotos falsas enviadas a GLM;
  - `InsNObs` (carta de daño) sobrescrita;
  - el link del dueño queda marcado como usado, y el dueño ya no puede enviar.

  Combinado con S-02, es el vector para escribir archivos.
- **Corrección:** la autorización tiene que salir del **token del link** (el `id` o un token de sesión emitido por `/solicitar_datos`), validado en el servidor. `inspeccion` y `rama` se obtienen del link, nunca del cuerpo. Es lo previsto en la fase 4.

### S-05: llamada a GLM insegura y frágil (`src/Service/Rest.php`)

- **Líneas 65-66:** `CURLOPT_SSL_VERIFYHOST/PEER = 0`. Cualquiera en el camino de red puede hacerse pasar por GLM y **capturar `DATOS_CLAIMS`** (usuario y contraseña de basic auth, línea 58) y los datos de la inspección.
- **Línea 61:** `CURLOPT_TIMEOUT => 0`, sin límite. Si GLM no responde, el proceso de PHP queda colgado. Con varios envíos a la vez se agotan los hilos de Apache: denegación de servicio.
- **Línea 79:** `echo` del error de cURL. Filtra detalles internos (host, error de TLS) al cliente y rompe el JSON de la respuesta.
- **Líneas 74-86:** no se revisa el código HTTP ni el cuerpo de la respuesta de GLM. El backend responde OK, marca el link como usado y la inspección puede no haber llegado.
- **Corrección:**
  - Verificar TLS; si GLM usa una CA interna, configurar `CURLOPT_CAINFO`.
  - `CURLOPT_CONNECTTIMEOUT` ~5 s y `CURLOPT_TIMEOUT` ~30 s.
  - Lanzar una excepción ante errores de red o códigos ≠ 2xx.
  - Nada de `echo`.
  - Idealmente `symfony/http-client` y envío asincrónico con reintentos (fase 4).
  - **[a verificar]** que `URL_ENDPOINT_INSPECCION_GLM` sea `https://`.

### S-06: `.env` versionado en git

- **Verificado:** `.env` está trackeado desde el commit `bc67504` ("primer commit repo nuevo") en GitLab. `.gitignore` excluye `.env.local`, `.env.prod` y `.env.local.php`, pero no `.env`.
- **[a verificar]:** si los valores del `.env` versionado son reales (de producción o de un entorno compartido). No lo leí. Variables sensibles:
  - `APP_SECRET`;
  - `JWT_PASSPHRASE`;
  - `BD_COM`, `USUARIO_BD_COM`, `PASSWORD_BD_COM`;
  - `ENCRYPT_KEY`, `ENCRYPT_IV`;
  - `DATOS_CLAIMS`;
  - `HASH_USUARIO_INFO`, `HASH_USUARIO_GLM` (son hashes, pero permiten ataque por fuerza bruta offline).
- **Escenario:** cualquiera con acceso de lectura al repo (miembros actuales o pasados, un token filtrado, o el repo público si lo fuera) tiene las credenciales de la base de GLM y del web service.
- **Corrección:**
  - Si tienen valores reales, **rotarlos todos**: contraseña de SQL Server, `DATOS_CLAIMS` con GLM, `APP_SECRET`, par de claves JWT + passphrase, contraseñas de `glm`/`info@lps.com.ar` y `ENCRYPT_KEY`/`IV`. Cambiar la clave de cifrado invalida los links vigentes y los de las fotos que tiene GLM: coordinarlo (ver S-03).
  - Dejar en `.env` solo valores de ejemplo y poner los reales en `.env.local` (no versionado) o en Symfony secrets.
  - Revisar la visibilidad del proyecto en GitLab. Borrar el historial no alcanza: igual hay que rotar.

### S-07: JWT `hash2` en la URL y posible escalamiento a administrador

- **Dónde:** `src/Service/EnlaceService.php:82-101`, `config/packages/security.yaml:5-10,19-23`, `config/packages/lexik_jwt_authentication.yaml:5`.
- **Qué pasa:**
  - El token se firma con la misma clave que usa el firewall `^/api`, con `username = $_ENV['USER']`. Lexik autentica cargando el usuario por el claim `username` desde el proveedor en memoria (`info@lps.com.ar`, `glm`, los dos `ROLE_ADMIN`).
  - **[a verificar]:** si `USER` vale `glm` o `info@lps.com.ar`, **cualquier asegurado recibe en la URL un token de administrador válido**. Con ese token podría llamar a `/api/generar_enlace` para cualquier inspección. Si `USER` es otro valor, el token no autentica en ningún lado y el riesgo baja a **Baja**.
  - Vencimiento: `token_ttl` está comentado, así que rige el de lexik por defecto, **1 hora** (`vendor/.../Configuration.php:55-56`). `JWT_TTL` (~56 días según la consigna) **no se usa**. Si en algún momento se activa, un token así valdría casi dos meses.
  - Hoy ningún endpoint de la app del asegurado exige ni valida `hash2`.
- **Corrección:**
  - No reutilizar el JWT de administración para el asegurado. Si hace falta un token de sesión del asegurado, que sea de otro tipo (otra clave o un claim de audiencia), con alcance a una sola inspección, vida corta, y que el firewall de admin lo rechace.
  - No mandarlo en la query: entregarlo en la respuesta de `/solicitar_datos` y que el frontend lo guarde en memoria (o en IndexedDB para retomar, fase 3).

---

## Medias

### S-08: sin rate limiting ni límite de intentos de login

- `src/EventListener/RateLimitListener.php:26-42`: todo el cuerpo está comentado. Además solo apuntaba a `/api/cotizador` (código de otro proyecto). El limiter `api` de `framework.yaml:8-13` no se usa.
- `/solicitar_datos` y `/index` están fuera de `/api` y sin límite. `/api/descargar_imagen` también, y eso habilita la explotación práctica de S-03.
- `/api/login` (`json_login`) no tiene `login_throttling`: fuerza bruta contra las contraseñas de `glm` e `info@lps.com.ar`.
- **Corrección:**
  - `login_throttling` en el firewall de login.
  - Rate limiter por IP en `/index`, `/solicitar_datos`, `/api/descargar_imagen` y en los endpoints públicos nuevos.
  - Si hay un proxy o balanceador adelante, configurar `trusted_proxies`.

### S-09: `FirePHPHandler` expone los logs en cabeceras HTTP

- **Dónde:** `src/Service/Log.php:34`. En `vendor/monolog/.../FirePHPHandler.php:172-176` el handler se activa si el `User-Agent` contiene `FirePHP/x.y`.
- **Escenario:** el atacante manda cualquier pedido con `User-Agent: FirePHP/1.0` y recibe en cabeceras `X-Wf-*` **todas las líneas de log de ese pedido**: errores internos, el payload completo que se manda a GLM (S-12), con los links de descarga de las fotos.
- **Corrección:** sacar el `FirePHPHandler`. Mejor todavía, reemplazar la clase `Log` estática por el logger de Monolog que ya configura `monolog.yaml`.

### S-10: el link se puede reutilizar indefinidamente

- **Dónde:** `src/Service/GrabarService.php:39,54,72` y `src/DTO/Grabar/GrabarInspeccionDTO.php:57-65`.
- El link se marca como usado solo si `carga_imagenes == "true"`. Con `"false"` (o cualquier otro texto), el envío se procesa completo: fotos guardadas, envío a GLM, carta de daño grabada, y el link sigue activo hasta el TTL.
- El control "El enlace ya fue utilizado." (`:54`) compara `bool == 'false'`, que en PHP 8 siempre da `false` (verificado). **Nunca se dispara.**
- **Escenario:** el asegurado manda fotos "buenas", después reenvía con otras. Las fotos se pisan, porque el nombre es la `descripcion`, y GLM recibe otro envío. Posible fraude: sustituir fotos después de una revisión.
- **Corrección:** cada confirmación cierra el link de forma atómica (`UPDATE … WHERE Estado = 1` y verificar `rowCount`). Estados explícitos e idempotencia (fase 4).

### S-11: subidas sin validación

- **Dónde:** `src/Form/Type/Grabar/ImagenesInspeccionType.php:27` (`FileType` sin restricciones), `GrabarService.php:99-124` y `src/Service/Compresor.php:15-36`.
- No hay límite de cantidad de imágenes, ni de tamaño (más allá de `upload_max_filesize` y `post_max_size` de PHP), ni de tipo.
- El MIME usado para comprimir es el declarado por el cliente (`getClientMimeType()`).
- GD abre la imagen sin controlar dimensiones: una "bomba de descompresión" (imagen chica que declara 30.000 × 30.000 px) agota la memoria.
- **Escenario:** pedidos con cientos de archivos grandes llenan el disco del servidor, o tiran PHP por memoria.
- **Corrección:**
  - Máximo de imágenes por inspección (las etapas de la rama).
  - Tamaño máximo por archivo.
  - Validar con `getimagesizefromstring`/`finfo` que sea JPEG o PNG real, con dimensiones máximas.
  - Re-encodear a JPEG.
  - Cuota por inspección (fase 4).

### S-12: logs con datos personales

- `src/Controller/IndexController.php:85`: registra el "teléfono" (en la práctica, modelo y cámaras del dispositivo) con inspección y rama, en cada apertura.
- `src/Service/Rest.php:53`: registra con nivel **error** el **payload completo** enviado a GLM: carta de daño, ubicación, dirección y links de descarga de las fotos.
- El log está en `var/log` o `LOGS`, dentro de la raíz web (S-01) y expuesto por S-09.
- **Corrección:**
  - Registrar solo identificadores y resultados (inspección, cantidad de fotos, código de respuesta de GLM).
  - Nivel `info` para lo normal.
  - Rotación y retención definidas.
  - Log fuera de la raíz web.

### S-13: errores con detalles internos

- Todos los errores devuelven 500. Algunos devuelven HTML de Symfony (excepciones sin capturar, ver el contrato). Si `APP_ENV=dev` o `APP_DEBUG=1` en producción **[a verificar]**, esas páginas muestran stack trace, rutas y configuración. Eso sería **Crítica**.
- Los mensajes de `AppException` vuelven al cliente: "No se encontró enlace para la inspección: X rama: Y". Esto sirve como oráculo para saber qué inspecciones tienen link activo (S-04).
- `Rest.php:79` hace `echo` de errores de cURL (S-05).
- **Corrección:**
  - `APP_ENV=prod` y `APP_DEBUG=0` en producción.
  - Respuestas JSON uniformes con códigos 4xx/5xx correctos.
  - Mensajes genéricos al cliente y detalle solo en el log, con el `ID error`.

### S-14: dependencias del backend

`composer audit` (2026-11-19) da avisos sobre Symfony 5.4 en estos paquetes:

- `symfony/http-foundation` (3): bypass de `access_control` con `HEAD`; bypass de reglas de ruta agregando la ruta al nombre del script; URLs generadas con host elegido por el cliente.
- `symfony/routing`: placeholders de host que permiten saltear el control de acceso por ruta.
- `symfony/security-http` (2).
- `symfony/http-kernel`.
- `symfony/config` (XXE).
- `symfony/filesystem`.
- `symfony/mime`.
- `symfony/validator`.
- `symfony/yaml`.

Los avisos cuyo detalle revisé (`security-http`, `validator`, `yaml`) se corrigen en **5.4.56**; para el resto hay que confirmar la versión en cada aviso. `symfony/security-guard` está abandonado. `lexik/jwt-authentication-bundle` está fijado en `2.19` exacto.

- **Corrección:**
  - `composer update "symfony/*"` dentro de 5.4 (a ≥ 5.4.56) y correr las pruebas.
  - Evaluar la migración a Symfony 6.4 o 7.x LTS.
  - Pasar lexik a `^2.19` para recibir parches.

### S-15: dependencias del frontend

`npm audit --omit=dev` encuentra **12** vulnerabilidades en producción (5 altas): `@angular/core`, `@angular/compiler` y `@angular/common` ≤ 19.2.25. Hay varias de XSS por saltear el saneamiento (atributos i18n, bindings bidireccionales, namespaces, host bindings) y otras de `HttpClient`/`HttpTransferCache`. También aparece `form-data` (inyección CRLF).

Hoy la app no usa i18n, `innerHTML` ni SSR, así que el impacto real es bajo, pero en la fase 2 se van a mostrar textos que vienen del backend.

- **Corrección:**
  - Actualizar a la última 19.2.x con los parches (o a 20 o 21 LTS).
  - `npm audit fix` para lo que no rompe.
  - Las 71 restantes son de herramientas de desarrollo (webpack-dev-server, etc.): se actualizan con el CLI.

### S-16: frontend sin CSP ni cabeceras; recursos de terceros en tiempo de ejecución

- `src/index.html` no define CSP. Las cabeceras dependen del hosting, que todavía no está definido.
- En tiempo de ejecución la app descarga:
  - **tesseract.js:** worker, core WASM y datos de idioma. `createWorker('eng')` sin rutas propias en `src/app/core/services/patente-ocr.service.ts:33` → por defecto desde el CDN de jsDelivr.
  - **COCO-SSD:** `cocoSsd.load()` en `detector-vehiculo.service.ts:17` → por defecto desde `storage.googleapis.com`.
- **Riesgos:**
  - Cadena de suministro: un CDN comprometido ejecuta código en la página que tiene la cámara y el GPS del asegurado.
  - Privacidad: la IP del asegurado va a terceros.
  - Disponibilidad: si el CDN está bloqueado o lento, el OCR queda colgado (por eso hay un timeout de 45 s).
- **Corrección:**
  - Servir el modelo y los archivos de tesseract desde el propio dominio (en `assets/`). Esto entra en la decisión pendiente sobre el OCR en el celular.
  - Cabeceras en el servidor: `Content-Security-Policy` (`default-src 'self'`; `connect-src` el backend; `img-src 'self' blob: data:`; `worker-src 'self' blob:`; `script-src 'self' 'wasm-unsafe-eval'`), `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, `Permissions-Policy: camera=(self), geolocation=(self)`, `frame-ancestors 'none'` y HSTS.

### S-17: datos sensibles en la URL del frontend

- La redirección trae `id` (el hash del link, que es la credencial), `inspeccion` y `hash2` (JWT) en la query (`EnlaceService.php:84-99`). Quedan en:
  - el historial del navegador;
  - los logs del servidor web y de proxies;
  - las capturas de pantalla que comparte el asegurado;
  - el `Referer` hacia el mismo origen.
- Además, `inspeccion` en claro es lo que habilita S-04.
- **Corrección:**
  - Que la URL lleve solo un token opaco (S-03).
  - El frontend lo lee al arrancar y lo saca de la barra con `history.replaceState`.
  - `Referrer-Policy: no-referrer`.
  - No mostrar ni mandar `inspeccion` en la URL.

---

## Bajas

### S-18: `existe_registro` con `LIKE '%hash'`

- **Dónde:** `src/Repository/EnlaceRepository.php:75-78`.
- Es un sufijo con comodines: `%` y `_` dentro del `id` llegan al `LIKE`. `base64_decode` (no estricto) ignora esos caracteres, así que el `id` se sigue descifrando.
- Está mitigado porque además se filtra por la inspección y la rama descifradas, pero:
  - no hay coincidencia exacta;
  - `REPLACE(Enlace,' ','') LIKE '%…'` obliga a recorrer toda la tabla (sin índice), lo que facilita un DoS combinado con S-08.
- **Corrección:** guardar el token en su propia columna indexada y comparar por igualdad.

### S-19: `obtener_enlace_inspeccion` pisa `$estado`

- **Dónde:** `src/Repository/EnlaceRepository.php:41` (`$estado = 1;`).
- El parámetro que calcula `GrabarService.php:39` no se usa nunca. Junto con S-10, la lógica de estados es engañosa: un link usado da "No se encontró enlace…" en lugar de "ya fue utilizado".
- **Corrección:** se reemplaza con los estados de la fase 4.

### S-20: TTL comparado como texto y solo al grabar

- **Dónde:** `src/Service/GrabarService.php:47-49`.
- Compara `date("Ymd H:i", …)` con `date('Ymd H:i')` como textos. Verifiqué que funciona si `Fecha_creacion` llega como `20261119 15:40` o `2026-11-19 15:40:00.000`. Si el driver la devuelve como `Nov 19 2026 03:40PM`, `strtotime` falla, la fecha queda en 1970 y **todos los links dan "caducado"**.
- Depende de la zona horaria de PHP (`APP_TIMEZONE`).
- `/index` y `/solicitar_datos` no controlan el TTL: un link vencido sigue mostrando las etapas y recién falla al enviar.
- **Corrección:** `DateTimeImmutable` + comparación de timestamps; `Fecha_creacion` como `datetime2`; vencimiento controlado en todos los endpoints.

### S-21: CORS

- **Dónde:** `config/packages/nelmio_cors.yaml`.
- Permite `PUT`, `PATCH` y `DELETE`, que no se usan.
- `allow_origin` sale de `CORS_ALLOW_ORIGIN` **[a verificar]**: tiene que ser una regex anclada (`^https://dominio-del-front$`), sin `.*` ni `localhost` en producción.
- No envía credenciales, lo cual está bien.
- **Corrección:** métodos `GET`, `POST`, `OPTIONS`; origen exacto del frontend de producción.

### S-22: `/api/obtener_preguntas` es código duplicado

- **Dónde:** `src/Controller/EnlaceController.php:95-121`.
- Es una copia de `descargar_imagen`, con el mismo traversal, aunque requiere JWT.
- **Corrección:** eliminarlo, o implementar lo que se pretendía.

### S-23: `mkdir` con `0777`

- **Dónde:** `GrabarService.php:91` y `Log.php:24`.
- En Windows los permisos se ignoran en gran parte (rigen las ACL de NTFS); en Linux dejaría carpetas escribibles por todos.
- **Corrección:** `0750` o `0755`, y revisar las ACL de las carpetas de fotos y logs.

### S-24: `user-scalable=no` / `maximum-scale=1`

- **Dónde:** `src/index.html:8` y `templates/base.html.twig:8`.
- No es un problema de seguridad sino de accesibilidad (WCAG 1.4.4): impide hacer zoom a personas con baja visión. iOS lo ignora desde la versión 10.
- **Corrección:** `width=device-width, initial-scale=1, viewport-fit=cover`. El zoom al enfocar inputs se evita con fuentes de 16 px o más (fase 8).

---

## Verificaciones que tenés que hacer vos

No leí `.env` ni las claves. Para cerrar los puntos **[a verificar]**:

1. **S-01:** en el servidor de producción, pedí `https://<host>/<ruta-del-backend>/composer.json`. Si responde 200, la raíz está expuesta. Revisá el `DocumentRoot` o `Alias` de Apache.
2. **S-06:** en el `.env` versionado, ¿hay valores reales en `PASSWORD_BD_COM`, `DATOS_CLAIMS`, `ENCRYPT_KEY`/`ENCRYPT_IV`, `JWT_PASSPHRASE` y `APP_SECRET`? ¿Coinciden con los de producción? ¿Quién tiene acceso al repo en GitLab y qué visibilidad tiene?
3. **S-07:** ¿`USER` vale `glm` o `info@lps.com.ar`?
4. **S-13:** en producción, ¿`APP_ENV=prod` y `APP_DEBUG` apagado? (También mirar `.env.local.php` si existe.)
5. **S-05:** ¿`URL_ENDPOINT_INSPECCION_GLM` es `https://`? ¿GLM usa un certificado de una CA interna?
6. **S-21:** ¿qué regex tiene `CORS_ALLOW_ORIGIN` en producción?
7. **S-01/S-02:** ¿`FILES_BASE` y `LOGS` quedan dentro de la carpeta publicada por Apache?
