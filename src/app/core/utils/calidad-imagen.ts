import { CalidadImagen } from '../../features/components/camera-capture/models/ImagenVehiculo';

/**
 * Umbrales aproximados: conviene calibrarlos con fotos reales.
 * - brillo: promedio de grises (0-255).
 * - nitidez: varianza del laplaciano sobre la imagen reducida a 320 px de ancho.
 */
export const UMBRAL_BRILLO_MINIMO = 60;
export const UMBRAL_NITIDEZ_MINIMA = 80;

export function analizarCalidad(fuente: HTMLCanvasElement): CalidadImagen {
  const ancho = 320;
  const alto = Math.max(3, Math.round(fuente.height * (ancho / fuente.width)));
  const canvas = document.createElement('canvas');
  canvas.width = ancho;
  canvas.height = alto;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { brillo: 0, nitidez: 0, oscura: false, borrosa: false };
  }
  ctx.drawImage(fuente, 0, 0, ancho, alto);
  const { data } = ctx.getImageData(0, 0, ancho, alto);

  const gris = new Float32Array(ancho * alto);
  let suma = 0;
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const g = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    gris[p] = g;
    suma += g;
  }
  const brillo = suma / gris.length;

  let s = 0;
  let s2 = 0;
  let n = 0;
  for (let y = 1; y < alto - 1; y++) {
    for (let x = 1; x < ancho - 1; x++) {
      const i = y * ancho + x;
      const lap = gris[i - ancho] + gris[i + ancho] + gris[i - 1] + gris[i + 1] - 4 * gris[i];
      s += lap;
      s2 += lap * lap;
      n++;
    }
  }
  const media = s / n;
  const nitidez = s2 / n - media * media;

  return {
    brillo: Math.round(brillo),
    nitidez: Math.round(nitidez),
    oscura: brillo < UMBRAL_BRILLO_MINIMO,
    borrosa: nitidez < UMBRAL_NITIDEZ_MINIMA,
  };
}
