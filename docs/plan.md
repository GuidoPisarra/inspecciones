# Plan de trabajo: autoinspección desde el celular

Seguimiento por fases. Cada fase termina en un punto de control; no se avanza sin OK.

| Fase | Estado |
|---|---|
| 0. Preparación y diagnóstico | **Terminada, esperando OK** |
| 1. Revisión de seguridad | Pendiente |
| 2. Conectar el frontend al backend real | Pendiente |
| 3. Resistencia a cortes | Pendiente |
| 4. Backend: foto por foto, estados, idempotencia | Pendiente |
| 5. Validación en el servidor | Pendiente |
| 6. Objeción, WhatsApp y escalamiento | Pendiente |
| 7. Canales alternativos (análisis) | Pendiente |
| 8. Compatibilidad Android/iOS | Pendiente (transversal) |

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

### Pendiente de la fase 0

- Ver el contenido real de `LPS_Inspecciones_datos` (etapas por rama: títulos, imágenes, `html`, `capturaFoto`). No consulté ninguna base. Lo ideal es un export de esa tabla o un acceso a una base local o de desarrollo.

### Decisiones o datos que necesito

1. ¿Qué frontend recibe hoy la redirección en producción (`URL_REDIRECCION_FRONT`)? ¿Hay una app Ionic además de `public/js`?
2. Export de `LPS_Inspecciones_datos` (todas las ramas), o una base de desarrollo local para pruebas.
3. ¿Hay entorno de pruebas de GLM o hay que simularlo siempre? (Por ahora, siempre doble de prueba.)
4. ¿Agrego PHPUnit (`symfony/phpunit-bridge`) al backend como dependencia de desarrollo? Hace falta para las fases 1 en adelante.

---

## Decisiones tomadas

- Rama de trabajo `feature/autoinspeccion` en los dos repos.

## Decisiones pendientes (de la consigna)

WhatsApp (proveedor y plantillas), datos de GLM (patente y teléfono), infraestructura de validación en el servidor, plazos del link de corrección, escalamiento, URL del frontend en producción y OCR en el celular.
