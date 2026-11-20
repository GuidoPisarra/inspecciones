/** Clases de COCO-SSD que aceptamos como vehículo (las camionetas suelen detectarse como "truck"). */
export const CLASES_VEHICULO = ['car', 'truck'];

export function esClaseVehiculo(clase: string): boolean {
  return CLASES_VEHICULO.includes(clase);
}

export interface Ubicacion {
  latitud: number;
  longitud: number;
  /** precisión en metros */
  precision: number;
}

export interface CalidadImagen {
  brillo: number;
  nitidez: number;
  oscura: boolean;
  borrosa: boolean;
}

export interface DeteccionVehiculo {
  clase: string;
  /** 0 a 100 */
  confianza: number;
  /** Porción de la imagen que ocupa el vehículo (0 a 1) */
  ocupacion: number;
}

export interface ImagenVehiculo {
  id: string;
  /** id de la toma (ver tomas.ts) */
  toma: string;
  archivo: File;
  /** object URL para mostrar la foto en pantalla */
  url: string;
  deteccion: DeteccionVehiculo | null;
  calidad: CalidadImagen;
  /** fecha y hora de captura (ISO) */
  fecha: string;
  ubicacion: Ubicacion | null;
  ancho: number;
  alto: number;
}

/** Subida de la foto al backend (modo por-foto) */
export type EstadoSubida = 'pendiente' | 'subiendo' | 'subida' | 'error';
