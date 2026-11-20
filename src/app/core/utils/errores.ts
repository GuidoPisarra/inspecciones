import { HttpErrorResponse } from '@angular/common/http';
import { CodigoEnlace } from '../models/inspeccion';

/** Convierte un error en un mensaje legible (y serializable para guardarlo en el store). */
export function mensajeError(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return 'No hay conexión con el servidor.';
    return `El servidor respondió con un error (${error.status}).`;
  }
  if (error instanceof Error) return error.message;
  return 'Ocurrió un error inesperado.';
}

/** Respuesta estándar del backend: { errores: string[], datos: ... } */
export interface RespuestaBackend<T> {
  errores: string[];
  datos: T;
}

/**
 * Interpreta un cuerpo que debería ser JSON pero puede venir con texto delante
 * (el backend a veces hace "echo" de errores antes del JSON) o directamente en HTML.
 */
export function leerRespuestaBackend<T>(cuerpo: unknown): RespuestaBackend<T> | null {
  if (cuerpo && typeof cuerpo === 'object' && Array.isArray((cuerpo as RespuestaBackend<T>).errores)) {
    return cuerpo as RespuestaBackend<T>;
  }
  if (typeof cuerpo !== 'string') return null;
  const inicio = cuerpo.indexOf('{"errores"');
  if (inicio < 0) return null;
  try {
    const json = JSON.parse(cuerpo.slice(inicio));
    return Array.isArray(json?.errores) ? json : null;
  } catch {
    return null;
  }
}

/** El backend agrega "ID error: xxx" para buscar el detalle en su log. */
export function idErrorBackend(errores: string[] | undefined): string | null {
  const linea = (errores ?? []).find((e) => e.startsWith('ID error:'));
  return linea ? linea.replace('ID error:', '').trim() : null;
}

const CODIGOS_ENLACE: CodigoEnlace[] = ['LINK_INVALIDO', 'LINK_USADO', 'LINK_VENCIDO'];

/** Error al abrir el link (/solicitar_datos). */
export function codigoErrorEnlace(error: unknown): CodigoEnlace {
  if (!(error instanceof HttpErrorResponse)) return 'ERROR';
  if (error.status === 0) return 'SIN_CONEXION';
  const codigo = leerRespuestaBackend<{ codigo?: string }>(error.error)?.datos?.codigo as CodigoEnlace | undefined;
  if (codigo && CODIGOS_ENLACE.includes(codigo)) return codigo;
  if (error.status === 404) return 'LINK_INVALIDO';
  return 'ERROR';
}

export type CodigoEnvio = 'SIN_CONEXION' | 'LINK_VENCIDO' | 'LINK_NO_ENCONTRADO' | 'FOTO_RECHAZADA' | 'ERROR';

export interface ErrorEnvio {
  codigo: CodigoEnvio;
  /** Para que el asegurado se lo pase a soporte */
  idError: string | null;
}

/** Códigos de los endpoints de recepción (/recepcion/...) y cómo se muestran */
const CODIGOS_RECEPCION: Record<string, CodigoEnvio> = {
  LINK_VENCIDO: 'LINK_VENCIDO',
  LINK_USADO: 'LINK_NO_ENCONTRADO',
  LINK_INVALIDO: 'LINK_NO_ENCONTRADO',
  YA_CONFIRMADA: 'LINK_NO_ENCONTRADO',
  FOTO_INVALIDA: 'FOTO_RECHAZADA',
  TOMA_INVALIDA: 'FOTO_RECHAZADA',
};

/** Error al subir una foto, confirmar o enviar la inspección completa (/api/grabar_inspeccion). */
export function errorDeEnvio(error: unknown): ErrorEnvio {
  if (error instanceof HttpErrorResponse && error.status === 0) return { codigo: 'SIN_CONEXION', idError: null };
  const respuesta = leerRespuestaBackend<{ codigo?: string }>(error instanceof HttpErrorResponse ? error.error : error);
  const errores = respuesta?.errores ?? [];
  const idError = idErrorBackend(errores);
  const codigo = respuesta?.datos?.codigo;
  if (codigo && CODIGOS_RECEPCION[codigo]) return { codigo: CODIGOS_RECEPCION[codigo], idError };
  if (errores.some((e) => e.includes('ha caducado'))) return { codigo: 'LINK_VENCIDO', idError };
  if (errores.some((e) => e.startsWith('No se encontró enlace'))) return { codigo: 'LINK_NO_ENCONTRADO', idError };
  return { codigo: 'ERROR', idError };
}
