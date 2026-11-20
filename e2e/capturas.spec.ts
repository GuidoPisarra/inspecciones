import { expect, Page, test } from '@playwright/test';
import { errorEnlace, HASH, simularBackend } from './backend-simulado';
import { abrirLink, completarFormulario } from './pasos';

/** Tamaños mínimos de aceptación de cada pantalla (ver docs/plan.md, fase 8) */
const TAMANIOS = [
  { nombre: '320x568', width: 320, height: 568 },
  { nombre: '390x844', width: 390, height: 844 },
  { nombre: '844x390', width: 844, height: 390 },
];

async function capturar(page: Page, pantalla: string, tamanio: string): Promise<void> {
  // Ninguna pantalla debe tener scroll horizontal
  const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(desborde, `scroll horizontal en ${pantalla} ${tamanio}`).toBeLessThanOrEqual(0);
  await page.screenshot({ path: `e2e/resultados/capturas/${pantalla}-${tamanio}.png`, fullPage: true });
}

for (const tamanio of TAMANIOS) {
  test.describe(`capturas ${tamanio.nombre}`, () => {
    test.use({ viewport: { width: tamanio.width, height: tamanio.height } });

    test('inicio y formulario', async ({ page }) => {
      await simularBackend(page, {});
      await page.goto(`/?id=${encodeURIComponent(HASH)}`);
      await expect(page.getByRole('button', { name: 'Comenzar' })).toBeVisible();
      await capturar(page, 'inicio', tamanio.nombre);

      await page.getByRole('button', { name: 'Comenzar' }).click();
      await page.getByRole('button', { name: 'Continuar' }).click();
      await expect(page.getByText('Elegí una opción')).toBeVisible();
      await capturar(page, 'formulario-errores', tamanio.nombre);
    });

    test('link usado', async ({ page }) => {
      await simularBackend(page, { solicitarDatos: [errorEnlace('LINK_USADO', 'El enlace ya fue utilizado.')] });
      await page.goto(`/?id=${encodeURIComponent(HASH)}`);
      await expect(page.getByRole('heading', { name: 'Esta inspección ya fue enviada' })).toBeVisible();
      await capturar(page, 'link-usado', tamanio.nombre);
    });

    test('sin conexión y retomar', async ({ page, context }) => {
      await simularBackend(page, {});
      await abrirLink(page);
      await page.getByRole('button', { name: 'Comenzar' }).click();
      await context.setOffline(true);
      await expect(page.getByRole('status').filter({ hasText: 'Sin conexión' })).toBeVisible();
      await capturar(page, 'aviso-sin-conexion', tamanio.nombre);
      await context.setOffline(false);

      await completarFormulario(page, false);
      await page.reload();
      await expect(page.getByRole('button', { name: 'Continuar donde lo dejaste' })).toBeVisible();
      await capturar(page, 'retomar', tamanio.nombre);
    });
  });
}
