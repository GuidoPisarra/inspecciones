import { Injectable, signal } from '@angular/core';

export interface OpcionesConfirmacion {
  titulo: string;
  mensaje: string;
  aceptar?: string;
  cancelar?: string;
  /** Muestra el botón de aceptar en rojo (acciones destructivas) */
  peligro?: boolean;
}

interface ConfirmacionPendiente extends OpcionesConfirmacion {
  resolver: (respuesta: boolean) => void;
}

/** Diálogo de confirmación propio (se muestra desde AppComponent). */
@Injectable({ providedIn: 'root' })
export class ConfirmacionService {
  readonly actual = signal<ConfirmacionPendiente | null>(null);

  confirmar(opciones: OpcionesConfirmacion): Promise<boolean> {
    this.actual()?.resolver(false);
    return new Promise((resolver) => this.actual.set({ ...opciones, resolver }));
  }

  responder(respuesta: boolean): void {
    const pendiente = this.actual();
    this.actual.set(null);
    pendiente?.resolver(respuesta);
  }
}
