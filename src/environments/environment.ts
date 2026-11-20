/**
 * Desarrollo (ng serve). Las llamadas a /backend las redirige el proxy (proxy.conf.json)
 * al backend Symfony de XAMPP.
 */
export const environment = {
  production: false,
  baseURL: 'http://localhost/app_inspecciones/public',
  /** 'por-foto': /recepcion/foto + /recepcion/confirmar (fase 4). 'completo': /api/grabar_inspeccion (endpoint viejo). */
  envio: 'por-foto' as 'por-foto' | 'completo',
};
