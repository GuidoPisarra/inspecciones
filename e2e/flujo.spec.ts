import { expect, test } from '@playwright/test';
import { errorEnlace, errorRecepcion, HASH, leerFoto, OK_DATOS, simularBackend } from './backend-simulado';
import { abrirLink, completarFormulario, enviar, irARevision, sacarFotos, TITULOS } from './pasos';

test.describe('link', () => {
  test('la redirección del backend abre la inspección y saca el link de la barra', async ({ page }) => {
    const pedidos = await simularBackend(page, {});
    await abrirLink(page);

    await expect(page.getByRole('heading', { name: 'Inspección de tu vehículo' })).toBeVisible();
    await expect(page.getByText('Inspección Nº 1234567')).toBeVisible();
    await expect(page).toHaveURL(/\/inicio$/);
    expect(pedidos.solicitarDatos).toHaveLength(1);
    expect(pedidos.solicitarDatos[0].postDataJSON()).toEqual({ id: HASH, telefono: '' });
  });

  test('sin link', async ({ page }) => {
    const pedidos = await simularBackend(page, {});
    await page.goto('/');

    await expect(page.getByRole('heading', { name: 'El link no es válido' })).toBeVisible();
    expect(pedidos.solicitarDatos).toHaveLength(0);
  });

  for (const [codigo, mensaje, titulo] of [
    ['LINK_INVALIDO', 'El enlace no es válido.', 'El link no es válido'],
    ['LINK_USADO', 'El enlace ya fue utilizado.', 'Esta inspección ya fue enviada'],
    ['LINK_VENCIDO', 'El enlace ha caducado.', 'El link venció'],
  ]) {
    test(`link rechazado: ${codigo}`, async ({ page }) => {
      await simularBackend(page, { solicitarDatos: [errorEnlace(codigo, mensaje)] });
      await abrirLink(page);

      await expect(page.getByRole('heading', { name: titulo })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Reintentar' })).toHaveCount(0);
    });
  }

  test('un corte breve al abrir se resuelve solo', async ({ page }) => {
    const pedidos = await simularBackend(page, { solicitarDatos: ['sin-conexion', OK_DATOS] });
    await abrirLink(page);

    await expect(page.getByRole('heading', { name: 'Inspección de tu vehículo' })).toBeVisible();
    expect(pedidos.solicitarDatos).toHaveLength(2);
  });

  test('sin conexión al abrir (y nada guardado): se puede reintentar', async ({ page }) => {
    const cortes = Array(4).fill('sin-conexion');
    await simularBackend(page, { solicitarDatos: [...cortes, OK_DATOS] });
    await abrirLink(page);

    // Primero reintenta solo con espera creciente (1 s, 2 s, 4 s)
    await expect(page.getByRole('heading', { name: 'No hay conexión' })).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByRole('heading', { name: 'Inspección de tu vehículo' })).toBeVisible();
  });

  test('al recargar la página se recuerda el link', async ({ page }) => {
    const pedidos = await simularBackend(page, {});
    await abrirLink(page);
    await page.getByRole('button', { name: 'Comenzar' }).click();
    await page.reload();

    await expect(page.getByRole('heading', { name: 'Inspección de tu vehículo' })).toBeVisible();
    expect(pedidos.solicitarDatos).toHaveLength(2);
    expect(pedidos.solicitarDatos[1].postDataJSON().id).toBe(HASH);
  });
});

test.describe('inspección completa (foto por foto)', () => {
  test('cada foto se sube al aceptarla y al final se confirma', async ({ page }) => {
    const pedidos = await simularBackend(page, {});
    await abrirLink(page);
    await completarFormulario(page);
    await sacarFotos(page);

    // Las fotos ya subieron mientras se sacaban las demás
    await expect.poll(() => pedidos.fotos.size).toBe(5);
    expect(pedidos.confirmar).toHaveLength(0);

    await irARevision(page);
    await expect(page.locator('.subida-subida')).toHaveCount(5);
    await expect(page.getByText('45000')).toBeVisible();
    await enviar(page);
    await expect(page.getByRole('heading', { name: '¡Listo, recibimos tu inspección!' })).toBeVisible();

    const fotos = pedidos.subirFoto.map(leerFoto);
    expect(fotos).toHaveLength(5);
    expect(fotos.map((foto) => foto.toma)).toEqual([
      'captureButtonLateralIzquierdo',
      'captureButtonLateralDerecho',
      'captureButtonTrasera',
      'captureButtonFrente',
      'captureButtonParabrisasDentro',
    ]);
    // El JPEG viaja binario (ya no como dataURL en texto)
    expect(fotos.every((foto) => foto.esJpeg)).toBe(true);
    expect(new Set(fotos.map((foto) => foto.fotoId)).size).toBe(5);

    expect(pedidos.confirmar).toHaveLength(1);
    expect(pedidos.confirmar[0].postDataJSON()).toEqual({
      id: HASH,
      preguntas: [
        { id: '027', respuesta: '45000' },
        { id: '006', respuesta: 'NO' },
        { id: 'CartaDanio', respuesta: 'Sin daños' },
      ],
    });
    expect(pedidos.grabarInspeccion).toHaveLength(0);

    // Ya enviada, no se puede volver a editar
    await page.goto('/formulario');
    await expect(page).toHaveURL(/\/inicio$/);
  });

  test('una foto que falló al subir se sube al enviar', async ({ page }) => {
    // La foto del frente falla al subir (el intento y sus 3 reintentos); las demás suben bien
    const pedidos = await simularBackend(page, { cortarToma: { toma: 'captureButtonFrente', veces: 4 } });
    await abrirLink(page);
    await completarFormulario(page);
    await sacarFotos(page);
    await irARevision(page);
    await expect(page.locator('.subida-error')).toHaveCount(1, { timeout: 15_000 });

    await enviar(page);

    await expect(page.getByRole('heading', { name: '¡Listo, recibimos tu inspección!' })).toBeVisible();
    expect(pedidos.fotos.size).toBe(5);
    expect(pedidos.confirmar).toHaveLength(1);
  });

  test('link vencido al confirmar', async ({ page }) => {
    await simularBackend(page, { confirmar: [errorRecepcion('LINK_VENCIDO', 410, 'El enlace ha caducado.')] });
    await abrirLink(page);
    await completarFormulario(page);
    await sacarFotos(page);
    await irARevision(page);
    await enviar(page);

    await expect(page.getByText('El link venció antes de que pudiéramos recibir la inspección')).toBeVisible();
    await expect(page.getByText('6740f3a2b1c9d')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reintentar' })).toHaveCount(0);
  });

  test('una foto rechazada por el servidor pide repetirla', async ({ page }) => {
    const rechazo = errorRecepcion('FOTO_INVALIDA', 400, 'El archivo no es una foto JPEG, PNG o WebP.');
    await simularBackend(page, { subirFoto: [rechazo, 'ok'] });
    await abrirLink(page);
    await completarFormulario(page);
    await sacarFotos(page);
    await irARevision(page);

    await expect(page.locator('.subida-error')).toHaveCount(1);
    await expect(page.locator('.card', { hasText: TITULOS[0] }).getByText('No se pudo subir')).toBeVisible();
  });
});
