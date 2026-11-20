import { defineConfig } from '@playwright/test';

/**
 * E2E con el backend simulado (page.route): nunca se llama al backend real,
 * porque se conecta a la base configurada en su .env.
 * El servidor usa la configuración "e2e" de ng serve, que no tiene proxy.
 */
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  reporter: [['list']],
  outputDir: 'e2e/resultados',
  use: {
    baseURL: 'http://localhost:4300',
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    permissions: ['camera', 'geolocation'],
    geolocation: { latitude: -34.6037, longitude: -58.3816 },
    locale: 'es-AR',
    trace: 'retain-on-failure',
    launchOptions: {
      // Cámara simulada (patrón de prueba de Chromium) sin pedir permiso
      args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
    },
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: {
    command: 'npx ng serve --configuration e2e',
    url: 'http://localhost:4300',
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
