import { Page, Request, Route } from '@playwright/test';
import datosEnlace from './fixtures/solicitar-datos.json';

export const HASH = 'TjNkOHZ2Ym1+abc/def+ghi=';

type Respuesta = { status: number; body: unknown } | 'sin-conexion';

export interface Escenario {
  solicitarDatos?: Respuesta[];
  grabarInspeccion?: Respuesta[];
  /** Respuesta de /recepcion/foto cuando no es la normal (por defecto el simulador guarda la foto) */
  subirFoto?: (Respuesta | 'ok')[];
  /** Corta la conexión las primeras `veces` que llega una foto de esa toma */
  cortarToma?: { toma: string; veces: number };
  confirmar?: Respuesta[];
}

export const OK_DATOS: Respuesta = { status: 200, body: { errores: [], datos: datosEnlace } };
export const OK_GRABAR: Respuesta = { status: 200, body: { errores: [], datos: { ok: 'ok' } } };
export const OK_CONFIRMAR: Respuesta = { status: 200, body: { errores: [], datos: { estado: 'RECIBIDA', ya_confirmada: false } } };

export function errorEnlace(codigo: string, mensaje: string): Respuesta {
  return { status: codigo === 'LINK_INVALIDO' ? 404 : 410, body: { errores: [mensaje], datos: { codigo } } };
}

export function errorGrabar(mensaje: string): Respuesta {
  return { status: 500, body: { errores: [mensaje, 'ID error: 6740f3a2b1c9d'], datos: [] } };
}

/** Error de los endpoints /recepcion/... (formato de RecepcionController) */
export function errorRecepcion(codigo: string, status: number, mensaje: string): Respuesta {
  return { status, body: { errores: [mensaje, 'ID error: 6740f3a2b1c9d'], datos: { codigo } } };
}

async function responder(route: Route, respuesta: Respuesta | undefined): Promise<void> {
  if (!respuesta) return route.abort('failed');
  if (respuesta === 'sin-conexion') return route.abort('internetdisconnected');
  return route.fulfill({ status: respuesta.status, contentType: 'application/json', body: JSON.stringify(respuesta.body) });
}

function siguiente<T>(lista: T[], cantidad: number): T {
  return lista[Math.min(cantidad - 1, lista.length - 1)];
}

/** Origen del ng serve de pruebas (ver playwright.config.ts) */
const ORIGEN_APP = 'http://localhost:4300';

export interface FotoRecibida {
  toma: string;
  fotoId: string;
  /** El archivo empieza con la firma de JPEG (FF D8 FF) */
  esJpeg: boolean;
}

/**
 * Simula el backend. Cada endpoint responde, en orden, con la lista del escenario
 * (la última se repite). Todo pedido que no vaya al ng serve de pruebas se corta,
 * incluido el Apache local (localhost:80): así ningún pedido llega a un backend real
 * ni a internet (el detector no se descarga y la app permite sacar las fotos sin validarlas).
 *
 * /recepcion/foto se comporta como el backend real: guarda una foto por toma y si llega
 * de nuevo el mismo foto_id la descarta (duplicada).
 */
export async function simularBackend(page: Page, escenario: Escenario) {
  const pedidos = {
    solicitarDatos: [] as Request[],
    grabarInspeccion: [] as Request[],
    subirFoto: [] as Request[],
    confirmar: [] as Request[],
    /** Lo que quedó guardado en el "servidor": una foto por toma */
    fotos: new Map<string, FotoRecibida>(),
  };

  await page.route((url) => url.origin !== ORIGEN_APP, (route) => route.abort('blockedbyclient'));
  await page.route(`${ORIGEN_APP}/backend/**`, async (route) => {
    const pedido = route.request();
    switch (new URL(pedido.url()).pathname) {
      case '/backend/solicitar_datos':
        pedidos.solicitarDatos.push(pedido);
        return responder(route, siguiente(escenario.solicitarDatos ?? [OK_DATOS], pedidos.solicitarDatos.length));
      case '/backend/api/grabar_inspeccion':
        pedidos.grabarInspeccion.push(pedido);
        return responder(route, siguiente(escenario.grabarInspeccion ?? [OK_GRABAR], pedidos.grabarInspeccion.length));
      case '/backend/recepcion/foto': {
        pedidos.subirFoto.push(pedido);
        const foto = leerFoto(pedido);
        const corte = escenario.cortarToma;
        if (corte?.toma === foto.toma && pedidos.subirFoto.filter((p) => leerFoto(p).toma === foto.toma).length <= corte.veces) {
          return responder(route, 'sin-conexion');
        }
        const respuesta = siguiente(escenario.subirFoto ?? ['ok'], pedidos.subirFoto.length);
        if (respuesta !== 'ok') return responder(route, respuesta);
        const duplicada = pedidos.fotos.get(foto.toma)?.fotoId === foto.fotoId;
        pedidos.fotos.set(foto.toma, foto);
        return responder(route, {
          status: 200,
          body: { errores: [], datos: { toma: foto.toma, foto_id: foto.fotoId, estado: 'PENDIENTE', duplicada } },
        });
      }
      case '/backend/recepcion/confirmar':
        pedidos.confirmar.push(pedido);
        return responder(route, siguiente(escenario.confirmar ?? [OK_CONFIRMAR], pedidos.confirmar.length));
      default:
        return route.abort('failed');
    }
  });

  return pedidos;
}

/** Partes de un multipart/form-data. Se decodifica en latin1 (1 byte = 1 carácter) para no romper los binarios. */
function partesMultipart(pedido: Request, codificacion: BufferEncoding): Map<string, { valor: string; archivo?: string; tipo?: string }> {
  const tipo = pedido.headers()['content-type'] ?? '';
  const limite = tipo.split('boundary=')[1];
  const cuerpo = pedido.postDataBuffer()?.toString(codificacion) ?? '';
  const campos = new Map<string, { valor: string; archivo?: string; tipo?: string }>();
  for (const parte of cuerpo.split(`--${limite}`)) {
    const [cabecera, ...resto] = parte.split('\r\n\r\n');
    const nombre = /name="([^"]+)"/.exec(cabecera)?.[1];
    if (!nombre) continue;
    campos.set(nombre, {
      valor: resto.join('\r\n\r\n').replace(/\r\n$/, ''),
      archivo: /filename="([^"]+)"/.exec(cabecera)?.[1],
      tipo: /Content-Type: (.+)/i.exec(cabecera)?.[1]?.trim(),
    });
  }
  return campos;
}

/** Campos de texto del multipart de /api/grabar_inspeccion (los archivos son dataURL en texto). */
export function camposMultipart(pedido: Request): Map<string, { valor: string; archivo?: string; tipo?: string }> {
  return partesMultipart(pedido, 'utf8');
}

export function leerFoto(pedido: Request): FotoRecibida {
  const campos = partesMultipart(pedido, 'latin1');
  return {
    toma: campos.get('toma')?.valor ?? '',
    fotoId: campos.get('foto_id')?.valor ?? '',
    esJpeg: (campos.get('archivo')?.valor ?? '').startsWith('\xff\xd8\xff'),
  };
}
