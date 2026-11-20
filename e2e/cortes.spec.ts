import { expect, test } from '@playwright/test';
import { errorEnlace, leerFoto, OK_CONFIRMAR, simularBackend } from './backend-simulado';
import { abrirLink, completarFormulario, contarGuardado, enviar, irARevision, sacarFotos, TITULOS } from './pasos';

test.describe('resistencia a cortes', () => {
  test('se corta la red a mitad de las fotos, se recarga y se retoma sin duplicar nada', async ({ page, context }) => {
    const pedidos = await simularBackend(page, {});
    await abrirLink(page);
    await completarFormulario(page);
    await sacarFotos(page, 3);

    await context.setOffline(true);
    await expect(page.getByRole('status').filter({ hasText: 'Sin conexión' })).toBeVisible();
    // Sin señal se puede seguir sacando fotos
    await sacarFotos(page, 2);
    await context.setOffline(false);
    await expect(page.getByText('Sin conexión.')).toHaveCount(0);

    await page.reload();
    await expect(page.getByText('Ya habías empezado esta inspección: tenés 5 de 5 fotos.')).toBeVisible();
    await page.getByRole('button', { name: 'Continuar donde lo dejaste' }).click();
    await expect(page).toHaveURL(/\/finish$/);
    await expect(page.locator('.card')).toHaveCount(5);
    await expect(page.getByText('45000')).toBeVisible();

    await enviar(page);
    await expect(page.getByRole('heading', { name: '¡Listo, recibimos tu inspección!' })).toBeVisible();

    // Al retomar se vuelven a mandar las fotos, pero siempre con el mismo id: el servidor queda con 5, una por toma
    const ids = new Set(pedidos.subirFoto.map((pedido) => leerFoto(pedido).fotoId));
    expect(ids.size).toBe(5);
    expect(pedidos.fotos.size).toBe(5);
    expect(pedidos.confirmar).toHaveLength(1);

    // Confirmado el envío, no queda nada guardado en el celular
    expect(await contarGuardado(page)).toEqual({ inspecciones: 0, fotos: 0 });
  });

  test('cerrar la página y volver a abrir el link retoma en la foto que faltaba', async ({ page, context }) => {
    await simularBackend(page, {});
    await abrirLink(page);
    await completarFormulario(page);
    await sacarFotos(page, 2);
    await page.close();

    const otra = await context.newPage();
    await simularBackend(otra, {});
    await abrirLink(otra);

    await expect(otra.getByText('tenés 2 de 5 fotos')).toBeVisible();
    await otra.getByRole('button', { name: 'Continuar donde lo dejaste' }).click();
    await expect(otra).toHaveURL(/\/camera-capture$/);
    await expect(otra.locator('.barra-superior h2')).toHaveText(TITULOS[2]);
    await expect(otra.getByRole('button', { name: 'Continuar (2/5)' })).toBeVisible();
  });

  test('sin señal al reabrir el link: sigue con lo guardado', async ({ page, context }) => {
    await simularBackend(page, {});
    await abrirLink(page);
    await completarFormulario(page);
    await sacarFotos(page, 1);
    await page.close();

    const otra = await context.newPage();
    const pedidos = await simularBackend(otra, { solicitarDatos: ['sin-conexion'] });
    await abrirLink(otra);

    // Reintenta con espera creciente (1 s, 2 s, 4 s) antes de usar la copia guardada
    await expect(otra.getByText('No pudimos conectarnos, pero seguimos con lo que ya tenías guardado')).toBeVisible({ timeout: 15_000 });
    expect(pedidos.solicitarDatos).toHaveLength(4);
    await otra.getByRole('button', { name: 'Continuar donde lo dejaste' }).click();
    await expect(otra.locator('.barra-superior h2')).toHaveText(TITULOS[1]);
  });

  test('la confirmación se corta y se reintenta sola', async ({ page }) => {
    const pedidos = await simularBackend(page, { confirmar: ['sin-conexion', OK_CONFIRMAR] });
    await abrirLink(page);
    await completarFormulario(page);
    await sacarFotos(page);
    await irARevision(page);
    await enviar(page);

    await expect(page.getByRole('heading', { name: '¡Listo, recibimos tu inspección!' })).toBeVisible();
    expect(pedidos.confirmar).toHaveLength(2);
    expect(pedidos.fotos.size).toBe(5);
  });

  test('se cierra la página con la confirmación cortada y al volver se completa', async ({ page }) => {
    await simularBackend(page, { confirmar: ['sin-conexion'] });
    await abrirLink(page);
    await completarFormulario(page);
    await sacarFotos(page);
    await irARevision(page);
    await enviar(page);
    await expect(page.getByText('Se cortó la conexión mientras se enviaba')).toBeVisible({ timeout: 15_000 });

    // Confirmar es idempotente: si la primera había llegado, el servidor responde OK otra vez
    await page.reload();
    const pedidos = await simularBackend(page, {
      confirmar: [{ status: 200, body: { errores: [], datos: { estado: 'RECIBIDA', ya_confirmada: true } } }],
    });
    await page.getByRole('button', { name: 'Continuar donde lo dejaste' }).click();
    await enviar(page);

    await expect(page.getByRole('heading', { name: '¡Listo, recibimos tu inspección!' })).toBeVisible();
    expect(pedidos.confirmar).toHaveLength(1);
    expect(await contarGuardado(page)).toEqual({ inspecciones: 0, fotos: 0 });
  });

  test('un link ya usado descarta lo guardado', async ({ page }) => {
    await simularBackend(page, {});
    await abrirLink(page);
    await completarFormulario(page);
    await sacarFotos(page, 1);
    expect((await contarGuardado(page)).fotos).toBe(1);

    await simularBackend(page, { solicitarDatos: [errorEnlace('LINK_USADO', 'El enlace ya fue utilizado.')] });
    await abrirLink(page);

    await expect(page.getByRole('heading', { name: 'Esta inspección ya fue enviada' })).toBeVisible();
    await expect.poll(() => contarGuardado(page)).toEqual({ inspecciones: 0, fotos: 0 });
  });
});
