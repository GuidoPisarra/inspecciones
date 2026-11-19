import { HttpErrorResponse } from '@angular/common/http';

/** Convierte un error en un mensaje legible (y serializable para guardarlo en el store). */
export function mensajeError(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return 'No hay conexión con el servidor.';
    return `El servidor respondió con un error (${error.status}).`;
  }
  if (error instanceof Error) return error.message;
  return 'Ocurrió un error inesperado.';
}
