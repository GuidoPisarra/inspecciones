import { expect, Page } from '@playwright/test';
import { HASH } from './backend-simulado';

export const TITULOS = ['Lateral Izquierdo', 'Lateral derecho', 'Trasera', 'Frente', 'Parabrisas interior'];

/** Simula la redirección del backend: URL_REDIRECCION_FRONT?id=...&lps=...&inspeccion=...&hash2=... */
export async function abrirLink(page: Page): Promise<void> {
  await page.goto(`/home?id=${encodeURIComponent(HASH)}&lps=true&inspeccion=1234567&hash2=jwt.de.prueba`);
}

export async function completarFormulario(page: Page, desdeElInicio = true): Promise<void> {
  if (desdeElInicio) await page.getByRole('button', { name: 'Comenzar' }).click();
  await expect(page).toHaveURL(/\/formulario$/);
  await page.getByLabel('Kilometraje').fill('45000');
  await page.locator('label.opcion', { hasText: 'NO' }).click();
  await page.getByLabel('Daños del vehículo').fill('Sin daños');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page).toHaveURL(/\/camera-capture$/);
}

/** Saca `cantidad` fotos a partir de la toma actual (la cámara pasa sola a la siguiente pendiente). */
export async function sacarFotos(page: Page, cantidad = TITULOS.length): Promise<void> {
  // Si el permiso ya está concedido la cámara se abre sola; si no, se muestra la explicación
  const obturador = page.getByRole('button', { name: 'Sacar foto' });
  const activar = page.getByRole('button', { name: 'Activar cámara' });
  await expect(obturador.or(activar)).toBeVisible();
  if (await activar.isVisible()) await activar.click();
  await page.waitForFunction(() => {
    const video = document.querySelector('video');
    return !!video && video.readyState >= 2 && video.videoWidth > 0;
  });
  for (let i = 0; i < cantidad; i++) {
    const antes = await page.getByRole('button', { name: /^Continuar \(\d\/5\)$/ }).textContent();
    await obturador.click();
    // Sin detector (se bloquea su descarga) la app deja usar la foto sin validar
    await page.locator('.previsualizacion .btn-primario').click();
    await expect(page.getByRole('button', { name: /^Continuar \(\d\/5\)$/ })).not.toHaveText(antes ?? '');
  }
}

export async function irARevision(page: Page): Promise<void> {
  await page.getByRole('button', { name: /Continuar \(5\/5\)/ }).click();
  await expect(page).toHaveURL(/\/finish$/);
}

export async function enviar(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Enviar inspección' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Enviar' }).click();
}

/** Cantidad de inspecciones y fotos guardadas en IndexedDB */
export function contarGuardado(page: Page): Promise<{ inspecciones: number; fotos: number }> {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const pedido = indexedDB.open('lps-inspecciones');
    pedido.onerror = () => reject(pedido.error);
    pedido.onsuccess = () => {
      const base = pedido.result;
      const transaccion = base.transaction(['inspecciones', 'fotos'], 'readonly');
      const inspecciones = transaccion.objectStore('inspecciones').count();
      const fotos = transaccion.objectStore('fotos').count();
      transaccion.oncomplete = () => {
        resolve({ inspecciones: inspecciones.result, fotos: fotos.result });
        base.close();
      };
    };
  }));
}
