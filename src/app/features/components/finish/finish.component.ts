import { Component, HostListener, inject, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { combineLatest, filter, Subscription, take } from 'rxjs';
import { Pregunta, Respuestas } from '../../../core/models/inspeccion';
import { Toma } from '../camera-capture/models/tomas';
import { selectImagenesPorToma, selectSubidas } from '../camera-capture/store/selectors/imagen-vehiculo.selector';
import { EstadoSubida } from '../camera-capture/models/ImagenVehiculo';
import { MODO_ENVIO } from '../../../core/utils/modo-envio';
import { InspeccionActions } from '../../../core/store/inspeccion/inspeccion.actions';
import { EstadoEnvio } from '../../../core/store/inspeccion/inspeccion.reducer';
import {
  selectEstadoEnvio,
  selectInspeccionState,
  selectPreguntas,
  selectRespuestas,
  selectTomas,
} from '../../../core/store/inspeccion/inspeccion.selectors';
import { ConfirmacionService } from '../../../core/services/confirmacion.service';
import { CodigoEnvio } from '../../../core/utils/errores';
import { borrarEnlaceGuardado } from '../../../core/utils/sesion-enlace';

interface MensajeEnvio {
  texto: string;
  reintentar: boolean;
}

export const MENSAJES_ENVIO: Record<CodigoEnvio, MensajeEnvio> = {
  SIN_CONEXION: {
    texto: 'Se cortó la conexión mientras se enviaba. Lo vamos a reintentar solo cuando vuelva la señal, o tocá "Reintentar". '
      + 'Tus fotos quedan guardadas en el celular: si cerrás la página, volvé a abrir el link.',
    reintentar: true,
  },
  LINK_VENCIDO: {
    texto: 'El link venció antes de que pudiéramos recibir la inspección. Pedile uno nuevo a tu productor.',
    reintentar: false,
  },
  LINK_NO_ENCONTRADO: {
    texto: 'Este link ya no está activo: es posible que la inspección ya se haya enviado. Si tenés dudas, consultá con tu productor.',
    reintentar: false,
  },
  FOTO_RECHAZADA: {
    texto: 'Una de las fotos no se pudo procesar. Tocá "Repetir foto" en la que dice "No se pudo subir" y volvé a enviar.',
    reintentar: false,
  },
  ERROR: {
    texto: 'No pudimos enviar la inspección. Probá de nuevo en unos minutos.',
    reintentar: true,
  },
};

const TEXTO_SUBIDA: Record<EstadoSubida, string> = {
  pendiente: 'Esperando para subir',
  subiendo: 'Subiendo…',
  subida: 'Subida',
  error: 'No se pudo subir',
};

@Component({
  selector: 'app-finish',
  standalone: false,
  templateUrl: './finish.component.html',
  styleUrl: './finish.component.scss'
})
export class FinishComponent implements OnDestroy {
  private readonly store = inject(Store);
  protected readonly mensajes = MENSAJES_ENVIO;
  protected readonly textoSubida = TEXTO_SUBIDA;
  protected readonly porFoto = inject(MODO_ENVIO) === 'por-foto';

  protected readonly vm$ = combineLatest({
    estado: this.store.select(selectInspeccionState),
    preguntas: this.store.select(selectPreguntas),
    respuestas: this.store.select(selectRespuestas),
    tomas: this.store.select(selectTomas),
    imagenesPorToma: this.store.select(selectImagenesPorToma),
    subidas: this.store.select(selectSubidas),
  });

  private envio: EstadoEnvio = 'borrador';
  private subs = new Subscription();

  constructor(
    private router: Router,
    private confirmacion: ConfirmacionService,
  ) {
    this.subs.add(this.store.select(selectEstadoEnvio).subscribe((envio) => (this.envio = envio)));
    // El link es de un solo uso: una vez enviada, una recarga no tiene que volver a abrirlo
    this.subs.add(
      this.store.select(selectEstadoEnvio).pipe(filter((envio) => envio === 'enviada'), take(1)).subscribe(() => borrarEnlaceGuardado())
    );
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  /** Avisa antes de cerrar o recargar la página mientras se envía */
  @HostListener('window:beforeunload', ['$event'])
  protected antesDeSalir(evento: BeforeUnloadEvent): void {
    if (this.envio === 'enviando') evento.preventDefault();
  }

  protected editable(envio: EstadoEnvio): boolean {
    return envio === 'borrador' || envio === 'error';
  }

  protected respuesta(pregunta: Pregunta, respuestas: Respuestas | null): string {
    return respuestas?.[pregunta.id] ?? '';
  }

  protected async enviar(): Promise<void> {
    const ok = await this.confirmacion.confirmar({
      titulo: '¿Enviar la inspección?',
      mensaje: 'Una vez enviada no vas a poder modificar los datos ni las fotos.',
      aceptar: 'Enviar',
    });
    if (ok) this.store.dispatch(InspeccionActions.enviar());
  }

  protected reintentar(): void {
    this.store.dispatch(InspeccionActions.enviar());
  }

  protected repetirFoto(toma: Toma): void {
    this.router.navigate(['/camera-capture'], { queryParams: { toma: toma.id } });
  }

  protected editarDatos(): void {
    this.router.navigate(['/formulario']);
  }
}
