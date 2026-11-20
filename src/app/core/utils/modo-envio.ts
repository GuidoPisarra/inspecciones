import { InjectionToken } from '@angular/core';
import { environment } from '../../../environments/environment';

/**
 * por-foto: cada foto se sube apenas se acepta (/recepcion/foto) y al final se confirma (/recepcion/confirmar).
 * completo: todo en un solo pedido a /api/grabar_inspeccion (endpoint anterior a la fase 4).
 */
export type ModoEnvio = 'por-foto' | 'completo';

export const MODO_ENVIO = new InjectionToken<ModoEnvio>('MODO_ENVIO', {
  providedIn: 'root',
  factory: () => environment.envio,
});
