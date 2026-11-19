# Contrato de la API de inspecciones (backend actual)

Relevado el 2026-11-19 leyendo el código de `app_inspecciones_back` (rama `main`, commit `bc67504`): controladores, DTOs, Form Types, validadores, repositorios, servicios y el frontend viejo (`public/js`, `templates/`). No se consultó ninguna base de datos. Lo que depende del contenido de las tablas está marcado como **a confirmar**.

Las referencias `archivo:línea` son relativas a la raíz del backend.

---

## 1. Resumen

| Método | Ruta | Acceso | Cuerpo | Lo usa |
|---|---|---|---|---|
| POST | `/api/login` | público | JSON `{username, password}` | GLM / info@lps.com.ar |
| POST | `/api/generar_enlace` | JWT (Bearer) | JSON `{inspeccion, rama}` | GLM |
| GET | `/index?id=<hash>` | público | — | el asegurado (link) |
| POST | `/solicitar_datos` | público (fuera de `/api`) | **JSON** `{id, telefono}` | frontend |
| POST | `/api/grabar_inspeccion` | **público** | multipart/form-data | frontend |
| GET | `/api/descargar_imagen?id=<hash>` | **público** | — | GLM |
| GET | `/api/obtener_preguntas?id=<hash>` | JWT | — | nadie (ver 2.7) |
| GET | `/render` | público | — | nadie (vista de prueba) |

Reglas de acceso: `config/packages/security.yaml:25-29`. El firewall `api` (`^/api`) es *stateless* con JWT; `/api/login`, `/api/grabar_inspeccion` y `/api/descargar_imagen` están en `PUBLIC_ACCESS`.

### Formato de respuesta JSON

Todas las respuestas JSON salen de `BaseController::respuesta()` (`src/Controller/BaseController.php:25`):

```json
{ "errores": ["mensaje", "ID error: 6740f3a2b1c9d"], "datos": { } }
```

- Éxito: `200`, `errores: []`, `datos` con el contenido.
- Error: **siempre `500`**, incluso para errores de validación del cliente. `datos` es `[]` (array vacío de PHP), no `{}`.
- El segundo elemento de `errores` suele ser `"ID error: <uniqid>"`, que se puede buscar en el log del servidor.
- **Hay caminos que no devuelven JSON** (ver cada endpoint): páginas Twig en HTML, la página de error de Symfony (excepción sin capturar) o texto suelto agregado por `echo`. El cliente tiene que tolerar respuestas no-JSON.

---

## 2. Endpoints

### 2.1 `POST /api/login`

`json_login` de Symfony con el handler de lexik (`security.yaml:12-18`).

- Pedido: `{"username": "glm", "password": "..."}`. Los usuarios están en memoria: `info@lps.com.ar` y `glm` (contraseñas hasheadas en `HASH_USUARIO_INFO` y `HASH_USUARIO_GLM`).
- Respuesta 200: `{"token": "<JWT>"}`. Respuesta 401: `{"code": 401, "message": "Invalid credentials."}`.
- Vencimiento del token: `token_ttl` está comentado en `config/packages/lexik_jwt_authentication.yaml:5`, así que rige el valor por defecto de lexik, **3600 s (1 hora)**. La variable `JWT_TTL` existe en `.env` pero no se usa.

### 2.2 `POST /api/generar_enlace`

`EnlaceController::generar_enlace` (`src/Controller/EnlaceController.php:25`).

- Cabecera: `Authorization: Bearer <JWT>`.
- Cuerpo **JSON** (`request_to_json`): `{"inspeccion": 1234567, "rama": 4}`. Los dos son obligatorios (`config/validator/GenerarEnlaceDTO.yml`) y enteros (`NumberType`).
- Proceso (`src/Service/EnlaceService.php:34`):
  1. `hash = base64( openssl_encrypt("inspeccion,rama", AES-128-CBC, ENCRYPT_KEY, 0, ENCRYPT_IV) )`. Como `openssl_encrypt` con opciones `0` ya devuelve base64, el hash es **base64 de base64** y puede tener `+`, `/` y `=`.
  2. `enlace = BASE_ENLACE + hash`.
  3. `INSERT INTO LPS_Inspecciones_enlace (Enlace, Nro_inspeccion, Nro_rama, Estado, Fecha_creacion)` con `Estado = 1` y `Fecha_creacion = date('Ymd H:i')` (texto).
- Respuesta 200: `{"errores": [], "datos": {"enlace": "<BASE_ENLACE><hash>"}}`.
- Errores 500: validación (mensajes del YAML), `"No se logró insertar el enlace."` o el genérico `"Ocurrió un error procesando la solicitud"`.
- El cifrado es determinístico (IV fijo): la misma inspección y rama dan siempre el mismo hash, y cada llamada inserta una fila nueva con el mismo `Enlace`.

### 2.3 `GET /index?id=<hash>`

`IndexController::index` (`src/Controller/IndexController.php:32`). Es la URL que recibe el asegurado.

| Caso | Qué pasa |
|---|---|
| Hash que no se puede descifrar | `desenciptar` devuelve `false`, hay `TypeError` (tipo de retorno `string`), se captura y se **renderiza la página Twig** `Index/index.html.twig` con "El enlace expiró, por favor solicite uno nuevo." (HTML 200). |
| Hash válido, fila con `Estado = 1` | 302 a `URL_REDIRECCION_FRONT?id=<hash urlencoded>&lps=true&inspeccion=<n>&hash2=<JWT>` |
| Hash válido, fila con `Estado = 0` (ya usado) o sin fila | 302 a la misma URL con `lps=false` |

- `existe_registro` (`src/Repository/EnlaceRepository.php:73`) busca `REPLACE(Enlace,' ','') LIKE '%<hash>'` y filtra por inspección y rama. Devuelve el `Estado` de la primera fila.
- **No se controla el vencimiento (TTL) acá.** Un link vencido redirige con `lps=true`; recién falla al enviar.
- `hash2`: JWT firmado con la clave de lexik y el payload `{username: $_ENV['USER'], roles: ['ROLE_USER'], inspeccion: <n>}` más `iat`/`exp` (1 h por defecto, ver 2.1). **Hoy ningún endpoint lo exige ni lo valida.**
- `URL_REDIRECCION_FRONT` en desarrollo apunta a `localhost:8100/home` (según el pedido; no leí el valor).
- El frontend recibe `id`, `lps`, `inspeccion` y `hash2` en la query string.

### 2.4 `POST /solicitar_datos`

`IndexController::solicitar_datos` (`src/Controller/IndexController.php:61`).

- Cuerpo **solo JSON**: `{"id": "<hash tal cual vino en ?id>", "telefono": "<texto libre>"}`.
  - `request_to_json` hace `json_decode` del cuerpo y lo pasa a `InputBag::replace(array)`. Con multipart o un cuerpo vacío, `json_decode` da `null` y hay **`TypeError` → 500 HTML**. Lo verifiqué con un script aislado.
  - `id` es obligatorio (`config/validator/ComienzoDTO.yml`). `telefono` no tiene validación, pero si falta, `setTelefono(null)` lanza `TypeError` (500 HTML). Hay que mandarlo siempre, aunque sea `""`.
  - El frontend viejo manda en `telefono` datos del dispositivo (SO y cámaras, `public/js/main.js:126`), no el teléfono del asegurado. Se guarda en el log.
- Respuesta 200 (`IndexController.php:82-89`):

```json
{
  "errores": [],
  "datos": {
    "informacion": [
      {
        "rama": "4",
        "titulo": "Frente",
        "descripcion": "…",
        "html": "&lt;div …&gt;…",
        "imagen": "images/…png",
        "capturaFoto": "1",
        "boton": "captureButton1",
        "posicion": "1",
        "claseCss": "…"
      }
    ],
    "preguntas": [
      { "idPregunta": "027", "descripcion": "KILOMETRAJE", "respuesta": [] },
      { "idPregunta": "006", "descripcion": "OBLEA TECNICA-POSEE VTV", "respuesta": { "SI": "SI", "NO": "NO" } },
      { "idPregunta": "CartaDanio", "descripcion": "CARTA DE DAÑO", "respuesta": [] }
    ],
    "inspeccion": "1234567",
    "rama": "4"
  }
}
```

#### `informacion` (etapas o pantallas)

Sale de `LPS_Inspecciones_datos WHERE Rama = :rama ORDER BY posicion` (`EnlaceRepository.php:109`). Las columnas se renombran en el `SELECT`: `Rama→rama`, `Titulo→titulo`, `Descripcion→descripcion`, `Html→html`, `Imagen→imagen`, `Captura_foto→capturaFoto`, `boton`, `posicion`, `claseCss`.

- **A confirmar con datos reales:** tipos (con PDO + SQL Server casi seguro llegan como texto), contenido de `html` (el frontend viejo lo desescapa con `&lt;`→`<` y lo inyecta con `innerHTML`, `public/js/clases/Etapa.js:18`), rutas de `imagen` (el frontend viejo les antepone `assets_url`, `public/js/etapas/inicio.js:17`) y qué etapas existen por rama.
- La primera etapa es el formulario de preguntas (el frontend viejo trata el índice 0 como formulario, `Administrador.js:56`). La última es la pantalla de envío (botón con id `enviar`).
- Rama 4 (autos): si la cobertura de la solicitud no incluye las coberturas 100, 101, 103 o 104, se quita la etapa cuyo `titulo` contiene "parabrisas" (`EnlaceService.php:72-77`, `EnlaceRepository.php:127`).
- La etapa cuyo título contiene "VTV" solo pide foto si la pregunta de VTV se respondió "SI" (`Administrador.js:62-68`). Esa regla vive solo en el frontend.
- No hay un campo que diga si la toma requiere vehículo o patente: hay que mapearlo en el frontend.

#### `preguntas`

Las devuelve una lista fija en el código (`EnlaceService.php:131`); el número de inspección no se usa. Hay otras preguntas comentadas (color, cubiertas, chapa, pintura, tapizado, resultado final).

- `respuesta: []` es texto libre. `CartaDanio` se muestra como textarea y el resto como input numérico.
- `respuesta: {clave: etiqueta}` es una lista de opciones. Ojo: en las preguntas comentadas hay claves numéricas (`{1: "ROJO", …}`); en JSON llegan como objeto con claves `"1"`, `"2"`…
- Valor que hay que devolver: el frontend viejo manda el **texto de la opción** (`option.textContent`, porque no setea `value`), es decir `"SI"` o `"NO"` (`Etapa.js:239-243`, `Etapa.js:280`). El comentario del backend dice que en las preguntas con opciones "se debe enviar el índice"; para VTV índice y texto coinciden. **A confirmar con GLM** para las demás.

#### Errores

| Caso | Respuesta |
|---|---|
| Falta `id` | 500 JSON con "Debe ingresar el id." |
| Cuerpo no JSON o falta `telefono` | 500 HTML (excepción sin capturar) |
| Link ya usado o inexistente (`Estado` 0 o sin fila) | `comprobar_enlace` es `false` y el método **no devuelve nada**: Symfony lanza "The controller must return a Response" → **500 HTML** |
| Error de descifrado o de base | Se captura y se **renderiza la plantilla Twig** `Index/Etapas/index.html.twig` → **200 HTML** |
| Link vencido | **No se detecta** (no se controla el TTL) |

### 2.5 `POST /api/grabar_inspeccion`

`GrabarController::grabar_inspeccion` (`src/Controller/GrabarController.php:24`) y `GrabarService::grabar_inspeccion` (`src/Service/GrabarService.php:36`).

#### Pedido (multipart/form-data)

| Campo | Tipo | Notas |
|---|---|---|
| `rama` | entero | Lo manda el cliente; **no se contrasta con el link** |
| `inspeccion` | entero | Ídem |
| `carga_imagenes` | `"true"` / `"false"` | **Obligatorio** (si falta, `TypeError` → 500 HTML; verificado). Solo con `"true"` se marca el link como usado |
| `imagenes[i][id]` | texto | No se usa en el servidor (GLM recibe el índice `i` como `idImagen`) |
| `imagenes[i][link]` | texto | Se sobrescribe en el servidor; mandar `""` |
| `imagenes[i][descripcion]` | texto | **Se usa como nombre de archivo** (espacios → `_`) y se manda a GLM. Tiene que ser única por inspección o las fotos se pisan |
| `imagenes[i][latitud]`, `[longitud]`, `[direccion]`, `[localidad]`, `[provincia]`, `[info_fraude]` | texto | Se reenvían a GLM tal cual. El frontend viejo los manda vacíos |
| `imagenes[i][file]` | archivo | Ver formato abajo |
| `preguntas[i][id]` | texto | `idPregunta` (`"027"`, `"006"`, `"CartaDanio"`) |
| `preguntas[i][descripcion]` | texto | Descripción de la pregunta |
| `preguntas[i][respuesta]` | texto | **Obligatorio en la práctica**: si falta o va vacío, `getRespuesta()` da `TypeError` al armar el JSON para GLM (500 genérico, con las fotos ya guardadas) |
| `preguntas[i][observacion]` | texto | Opcional. El frontend viejo manda `observaciones` (con "s"), así que **nunca llega** (verificado) |

#### Formato de la foto

Lo que manda el frontend viejo es un `File` cuyo **contenido es el dataURL en texto** (`data:image/png;base64,...`), con nombre `foto<Titulo>.png` y tipo `image/png` (`Administrador.js:363`). El servidor (`GrabarService.php:99-132`):

1. Mueve el archivo a `<proyecto><FILES_BASE><inspeccion>/<descripcion>.<extensión del nombre del cliente>`.
2. Lee el contenido, saca el prefijo `data:image/<algo>;base64,` y hace `base64_decode`. Si se manda un JPEG binario, `base64_decode` lo corrompe.
3. Usa el **MIME declarado por el cliente** para comprimir: solo `image/jpeg` o `image/png`. Con otro MIME no comprime, no avisa y el link de descarga queda roto.
4. Comprime a JPEG calidad 75 en `.../<inspeccion>/zip/<mismo nombre>`, aunque la extensión diga `.png`.
5. Genera `link = BASE_URL + "api/descargar_imagen?id=" + cifrar("inspeccion,rama,Ymd,nombre_archivo")`.

**Para el frontend nuevo:** mandar `new File([dataURL], '<toma>.jpg', {type: 'image/jpeg'})`, donde `dataURL` es el texto `data:image/jpeg;base64,...`. No mandar el `Blob` JPEG binario.

#### Proceso del servidor (en orden, sin transacción)

1. Busca el link: `SELECT * FROM LPS_Inspecciones_enlace WHERE Nro_rama, Nro_inspeccion, Estado = :estado`. El parámetro `$estado` se pisa con `1` (`EnlaceRepository.php:41`), así que **siempre busca links activos**. Si no hay → `AppException("No se encontró enlace para la inspección: <n> rama: <r>")`.
2. TTL: `date("Ymd H:i", Fecha_creacion + TTL_ENLACE segundos) < date('Ymd H:i')` → "El enlace ha caducado.". Es una **comparación de textos**: funciona solo porque el formato `Ymd H:i` ordena bien.
3. "El enlace ya fue utilizado.": compara `bool == 'false'`, que en PHP 8 siempre es `false`. **Nunca se dispara** (y el paso 1 ya filtró `Estado = 1`).
4. Guarda y comprime las fotos (ver arriba). Crea las carpetas con `mkdir 0777`.
5. `UPDATE InspecNov SET InsNIdExterno = <inspeccion> WHERE EmpCod=1 AND InsNNroInterno AND InsNRamCod`.
6. Llama a GLM (`src/Service/Rest.php`): POST JSON a `URL_ENDPOINT_INSPECCION_GLM` con basic auth `DATOS_CLAIMS`:

    ```json
    {
      "fechaCarga": "Y-m-d H:i:s",
      "idInspeccion": 1234567,
      "imagenes": [ { "idImagen": 0, "linkImagen": "…", "descripcion": "…", "latitud": "", "longitud": "", "direccion": "", "localidad": "", "provincia": "", "infoFraude": "" } ],
      "preguntas": { "0": { "idPregunta": "027", "descripcion": "KILOMETRAJE", "respuesta": "1000", "observacion": null } },
      "CartaDanio": "texto"
    }
    ```

    - `preguntas` sale como **objeto** si `CartaDanio` no es la última (por los índices saltados).
    - **No se revisa la respuesta de GLM** ni el código HTTP.
    - Si cURL falla, hace `echo` del error. Ese texto se mete delante del JSON de respuesta y el cliente recibe un cuerpo no parseable.
7. `UPDATE InspecNov SET InsNObs = <carta de daño>`.
8. Si `carga_imagenes == "true"`: `UPDATE LPS_Inspecciones_enlace SET Estado = 0` para esa inspección y rama.

#### Respuesta

- 200: `{"errores": [], "datos": {"ok": "ok"}}`. Puede ser 200 aunque GLM haya fallado.
- 500 JSON: mensajes de `AppException` ("No se encontró enlace…", "El enlace ha caducado.") o el genérico "Ocurrió un error procesando la solicitud", siempre con `"ID error: …"`.
- 500 HTML: falta `carga_imagenes`, tipos inválidos.

#### Idempotencia y reintentos

No hay ninguna. Si un reintento llega después de que el primero marcó `Estado = 0`, responde "No se encontró enlace…" aunque la inspección se haya grabado. Si el primero falló a mitad de camino, las fotos quedan en disco y el link sigue activo. **El frontend tiene que tratar "No se encontró enlace" después de un envío dudoso como un posible éxito** hasta que la fase 4 agregue idempotencia real.

### 2.6 `GET /api/descargar_imagen?id=<hash>`

`EnlaceController::descargar_imagen` (`src/Controller/EnlaceController.php:67`). Lo consume GLM.

- Descifra `id` y espera 4 partes `inspeccion,rama,fecha,nombre`. Si no → 500 "El hash para la imagen es incorrecto.".
- Sirve `<proyecto><FILES_BASE><inspeccion>\zip\<nombre>` como adjunto `image/jpeg`.
- Si el archivo no existe → 500 JSON genérico.
- El comando `EliminarArchivosAntiguos` borra las carpetas de inspecciones con más de N días; después de eso el link devuelve 500.

### 2.7 `GET /api/obtener_preguntas`

Exige JWT, pero su código es una copia literal de `descargar_imagen` (`EnlaceController.php:95-121`): no devuelve preguntas. Es código muerto o quedó mal conectado.

### 2.8 `GET /render`

Renderiza `Index/index.html.twig` sin variables. Es una vista de prueba.

---

## 3. Variables de entorno usadas (solo nombres)

`APP_ENV`, `APP_SECRET`, `VERSION`, `ENVIO_EMAILS`, `CORREO_ENVIOS`, `LOGS`, `APP_TIMEZONE`, `JWT_SECRET_KEY`, `JWT_PUBLIC_KEY`, `JWT_PASSPHRASE`, `JWT_TTL` (sin uso), `BD_COM`, `USUARIO_BD_COM`, `PASSWORD_BD_COM`, `LOCK_DSN`, `BASE_URL`, `BASE_ENLACE`, `ASSETS_URL`, `FILES_BASE`, `URL_ENDPOINT_INSPECCION_GLM`, `DATOS_CLAIMS`, `TTL_ENLACE` (segundos), `URL_REDIRECCION_FRONT`, `USER`, `ENCRYPT_KEY`, `ENCRYPT_IV`, `HASH_USUARIO_INFO`, `HASH_USUARIO_GLM`, `CORS_ALLOW_ORIGIN`.

## 4. Tablas que toca (inferidas de las consultas)

| Tabla | Columnas usadas | Operaciones |
|---|---|---|
| `LPS_Inspecciones_enlace` | `Enlace`, `Nro_inspeccion`, `Nro_rama`, `Estado` (1 activo, 0 usado), `Fecha_creacion` (texto `Ymd H:i`) | INSERT, SELECT, UPDATE |
| `LPS_Inspecciones_datos` | `Rama`, `Titulo`, `Descripcion`, `Html`, `Imagen`, `Captura_foto`, `boton`, `posicion`, `claseCss` | SELECT |
| `InspecNov` (GLM) | `EmpCod`, `InsNNroInterno`, `InsNRamCod`, `InsNIdExterno`, `InsNObs`, `InsNSolNro` | UPDATE, JOIN |
| `SolRieCob` (GLM) | `EmpCod`, `RamCod`, `SolNro`, `Sol14CobCod` | SELECT |

## 5. Diferencias con el frontend Angular actual

| Tema | Angular hoy | Contrato real |
|---|---|---|
| Inicio | Genera un id aleatorio (`crearId()`) al tocar "Comenzar" | Leer `id` (y `lps`, `inspeccion`, `hash2`) de la URL y llamar a `/solicitar_datos` |
| Endpoints | `POST /inspecciones` (JSON) y `POST /agregarImagen` (multipart), inventados | Un solo `POST /api/grabar_inspeccion` multipart con todo junto |
| Tomas | 5 fijas en `tomas.ts` | Etapas de `datos.informacion` (varían por rama, parabrisas y VTV) |
| Preguntas | Póliza, patente, km, VTV (bool) y carta de daño fijos | `datos.preguntas` dinámico; VTV como `"SI"`/`"NO"`; sin póliza ni patente |
| Foto | `File` JPEG binario | `File` con el **dataURL en texto**, tipo `image/jpeg`, nombre `.jpg` |
| Metadatos de la foto | brillo, nitidez, clase, confianza, patente, precisión GPS | Solo `latitud`, `longitud`, `direccion`, `localidad`, `provincia`, `info_fraude` (texto). Lo demás podría ir en `info_fraude` (a definir) |
| Envío | Primero datos y después foto por foto, con reintentos | Todo en un pedido; no idempotente (ver 2.5) |
| `baseURL` | Vacío | Hace falta environment de desarrollo y de producción, y proxy en `ng serve` |
