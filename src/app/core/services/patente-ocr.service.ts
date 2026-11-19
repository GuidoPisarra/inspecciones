import { Injectable } from '@angular/core';
import type { Worker } from 'tesseract.js';
import { extraerPatente } from '../models/inspeccion';

/** Si el OCR no responde en este tiempo (ej. sin conexión al CDN), se da por no leída */
const TIEMPO_MAXIMO_MS = 45000;

function conTiempoMaximo<T>(promesa: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Tiempo de espera agotado')), ms);
    promesa.then(
      (valor) => { clearTimeout(timer); resolve(valor); },
      (error) => { clearTimeout(timer); reject(error); }
    );
  });
}

/**
 * Lee la patente de una foto con Tesseract (OCR en el navegador).
 * La librería se carga recién la primera vez que se usa, para no agrandar la carga inicial.
 * Nota: Tesseract descarga su motor y el idioma desde un CDN la primera vez.
 */
@Injectable({ providedIn: 'root' })
export class PatenteOcrService {
  private worker?: Promise<Worker>;

  private obtenerWorker(): Promise<Worker> {
    if (!this.worker) {
      this.worker = import('tesseract.js')
        .then(async (modulo) => {
          // tesseract.js es CommonJS: según el bundler, las funciones vienen dentro de "default"
          const tesseract = ((modulo as any).default ?? modulo) as typeof modulo;
          const worker = await tesseract.createWorker('eng', undefined, {
            // Sin esto, un error al descargar el idioma queda como error no capturado
            errorHandler: (error: unknown) => console.warn('Tesseract:', error),
          });
          await worker.setParameters({
            // Solo letras y números (el modo de segmentación se deja en AUTO: SPARSE_TEXT no lee bien las patentes)
            tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ',
          });
          return worker;
        })
        .catch((error) => {
          this.worker = undefined;
          throw error;
        });
    }
    return this.worker;
  }

  /** Devuelve la patente encontrada (normalizada, ej. "AB123CD") o null. */
  async leerPatente(imagen: File | HTMLCanvasElement): Promise<string | null> {
    try {
      const worker = await conTiempoMaximo(this.obtenerWorker(), TIEMPO_MAXIMO_MS);
      const { data } = await conTiempoMaximo(worker.recognize(imagen), TIEMPO_MAXIMO_MS);
      return extraerPatente(data.text);
    } catch (error) {
      // Se descarta el worker para que el próximo intento empiece de cero
      const worker = this.worker;
      this.worker = undefined;
      worker?.then((w) => w.terminate()).catch(() => { /* ignorar */ });
      throw error;
    }
  }
}
