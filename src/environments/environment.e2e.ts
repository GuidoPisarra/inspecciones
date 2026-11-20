/**
 * Pruebas E2E (ng serve --configuration e2e): el backend lo simula Playwright (e2e/backend-simulado.ts).
 * No cambiar: las pruebas no deben llegar nunca a un backend real.
 */
export const environment = {
  production: false,
  baseURL: '/backend',
  envio: 'por-foto' as 'por-foto' | 'completo',
};
