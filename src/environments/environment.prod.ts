export const environment = {
  production: true,
  baseURL: 'http://localhost/app_inspecciones/public',
  /** 'por-foto': /recepcion/foto + /recepcion/confirmar (fase 4). 'completo': /api/grabar_inspeccion (endpoint viejo). */
  envio: 'por-foto' as 'por-foto' | 'completo',
};
