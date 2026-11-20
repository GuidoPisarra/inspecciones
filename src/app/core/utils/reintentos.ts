import { HttpErrorResponse } from '@angular/common/http';
import { InjectionToken } from '@angular/core';

/** Espera antes del primer reintento; se duplica en cada intento (1 s, 2 s, 4 s…). */
export const ESPERA_REINTENTO_MS = new InjectionToken<number>('ESPERA_REINTENTO_MS', {
  providedIn: 'root',
  factory: () => 1000,
});

/** Reintentos automáticos al abrir el link y al enviar (además, se reintenta cuando vuelve la conexión). */
export const MAX_REINTENTOS = 3;

/** intento empieza en 1 */
export function esperaCreciente(base: number, intento: number): number {
  return base * 2 ** (intento - 1);
}

/** Vale la pena reintentar: no llegó al servidor o el servidor falló (no un rechazo del link). */
export function esErrorTransitorio(error: unknown): boolean {
  return error instanceof HttpErrorResponse && (error.status === 0 || error.status >= 500);
}
