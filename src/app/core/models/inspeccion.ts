export interface DatosInspeccion {
  poliza: string;
  patente: string;
  kilometraje: number;
  tieneVtv: boolean;
  cartaDanio: string;
}

/** Formatos de patente argentina: ABC123 (viejo) y AB123CD (Mercosur). */
export const PATENTE_REGEX = /^([A-Z]{3}\d{3}|[A-Z]{2}\d{3}[A-Z]{2})$/;

export function normalizarPatente(texto: string): string {
  return (texto ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Busca una patente argentina dentro de un texto leído por OCR. */
export function extraerPatente(texto: string): string | null {
  const limpio = (texto ?? '').toUpperCase();
  // Primero palabra por palabra, después todo junto (el OCR a veces separa los caracteres)
  const candidatos = [...limpio.split(/\s+/), limpio.replace(/[^A-Z0-9]/g, '')];
  for (const candidato of candidatos) {
    const normalizado = normalizarPatente(candidato);
    const encontrado = normalizado.match(/[A-Z]{2}\d{3}[A-Z]{2}|[A-Z]{3}\d{3}/);
    if (encontrado) return encontrado[0];
  }
  return null;
}
