import { Injectable } from '@angular/core';
import * as cocoSsd from '@tensorflow-models/coco-ssd';
import '@tensorflow/tfjs';
import { DeteccionVehiculo, esClaseVehiculo } from '../../features/components/camera-capture/models/ImagenVehiculo';

/**
 * Carga el modelo COCO-SSD una sola vez para toda la app.
 * Se llama a cargar() desde el inicio y el formulario para que el modelo
 * ya esté listo cuando el usuario llega a la cámara.
 */
@Injectable({ providedIn: 'root' })
export class DetectorVehiculoService {
  private modelo?: Promise<cocoSsd.ObjectDetection>;

  cargar(): Promise<cocoSsd.ObjectDetection> {
    if (!this.modelo) {
      this.modelo = cocoSsd.load().catch((error) => {
        this.modelo = undefined; // permite reintentar
        throw error;
      });
    }
    return this.modelo;
  }

  /** Devuelve el vehículo con mayor confianza, o null si no hay ninguno. */
  async detectarVehiculo(fuente: HTMLVideoElement | HTMLCanvasElement): Promise<DeteccionVehiculo | null> {
    const modelo = await this.cargar();
    const predicciones = await modelo.detect(fuente, 10, 0.3);
    const mejor = predicciones
      .filter((p) => esClaseVehiculo(p.class))
      .sort((a, b) => b.score - a.score)[0];
    if (!mejor) return null;

    const ancho = fuente instanceof HTMLVideoElement ? fuente.videoWidth : fuente.width;
    const alto = fuente instanceof HTMLVideoElement ? fuente.videoHeight : fuente.height;
    const [, , w, h] = mejor.bbox;
    return {
      clase: mejor.class,
      confianza: Math.round(mejor.score * 1000) / 10,
      ocupacion: ancho && alto ? (w * h) / (ancho * alto) : 0,
    };
  }
}
