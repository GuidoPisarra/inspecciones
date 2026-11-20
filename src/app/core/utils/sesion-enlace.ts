/**
 * Guarda el hash del link en sessionStorage para que una recarga de la página no lo pierda.
 * En la fase 3 se reemplaza por el guardado completo en IndexedDB.
 */
const CLAVE_ENLACE = 'lps-inspeccion-enlace';

export function leerEnlaceGuardado(): string | null {
  try {
    return sessionStorage.getItem(CLAVE_ENLACE);
  } catch {
    return null;
  }
}

export function guardarEnlace(hash: string): void {
  try {
    sessionStorage.setItem(CLAVE_ENLACE, hash);
  } catch {
    // sin sessionStorage (modo privado estricto): solo se pierde la recuperación al recargar
  }
}

export function borrarEnlaceGuardado(): void {
  try {
    sessionStorage.removeItem(CLAVE_ENLACE);
  } catch {
    // nada que borrar
  }
}
