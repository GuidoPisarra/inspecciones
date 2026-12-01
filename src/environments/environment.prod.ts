export const environment = {
  production: true,
  //baseURL: 'http://localhost/app_inspecciones/public',
  baseURL: 'https://test-inspecciones-back.lps.com.ar',

  /** 'por-foto': /recepcion/foto + /recepcion/confirmar (fase 4). 'completo': /api/grabar_inspeccion (endpoint viejo). */
  envio: 'por-foto' as 'por-foto' | 'completo',
};
