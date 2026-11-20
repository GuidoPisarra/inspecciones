import { Component, inject, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { combineLatest, map, take } from 'rxjs';
import { CodigoEnlace } from '../../../core/models/inspeccion';
import { DetectorVehiculoService } from '../../../core/services/detector-vehiculo.service';
import { InspeccionActions } from '../../../core/store/inspeccion/inspeccion.actions';
import {
  selectCarga,
  selectDesdeCache,
  selectErrorEnlace,
  selectHash,
  selectNumeroInspeccion,
  selectProgresoRestaurado,
  selectRespuestas,
  selectRestauracion,
  selectTomas,
} from '../../../core/store/inspeccion/inspeccion.selectors';
import { selectImagenesPorToma } from '../camera-capture/store/selectors/imagen-vehiculo.selector';
import { guardarEnlace, leerEnlaceGuardado } from '../../../core/utils/sesion-enlace';

interface MensajeEnlace {
  titulo: string;
  texto: string;
  reintentar: boolean;
}

export const MENSAJES_ENLACE: Record<CodigoEnlace, MensajeEnlace> = {
  LINK_INVALIDO: {
    titulo: 'El link no es válido',
    texto: 'Revisá que lo hayas abierto completo desde el mensaje que te enviamos. Si sigue sin funcionar, pedile un link nuevo a tu productor.',
    reintentar: false,
  },
  LINK_USADO: {
    titulo: 'Esta inspección ya fue enviada',
    texto: 'Ya recibimos las fotos de este link. Si necesitás corregir algo, comunicate con tu productor.',
    reintentar: false,
  },
  LINK_VENCIDO: {
    titulo: 'El link venció',
    texto: 'Por seguridad, el link dura un tiempo limitado. Pedile uno nuevo a tu productor.',
    reintentar: false,
  },
  SIN_CONEXION: {
    titulo: 'No hay conexión',
    texto: 'Revisá que tengas señal o Wi-Fi y tocá "Reintentar".',
    reintentar: true,
  },
  ERROR: {
    titulo: 'No pudimos abrir la inspección',
    texto: 'Hubo un problema de nuestro lado. Probá de nuevo en unos minutos.',
    reintentar: true,
  },
};

@Component({
  selector: 'app-inicio',
  templateUrl: './inicio.component.html',
  styleUrl: './inicio.component.scss',
  standalone: false
})
export class InicioComponent implements OnInit {
  private readonly store = inject(Store);
  protected readonly mensajes = MENSAJES_ENLACE;

  /** Fotos ya sacadas y paso al que hay que volver si se retoma una inspección empezada */
  private readonly avance$ = combineLatest([
    this.store.select(selectTomas),
    this.store.select(selectImagenesPorToma),
    this.store.select(selectRespuestas),
  ]).pipe(
    map(([tomas, porToma, respuestas]) => {
      const fotos = tomas.filter((toma) => !!porToma[toma.id]).length;
      const destino = !respuestas ? '/formulario' : fotos === tomas.length ? '/finish' : '/camera-capture';
      return { fotos, total: tomas.length, destino };
    })
  );

  protected readonly vm$ = combineLatest({
    carga: this.store.select(selectCarga),
    restauracion: this.store.select(selectRestauracion),
    error: this.store.select(selectErrorEnlace),
    numero: this.store.select(selectNumeroInspeccion),
    desdeCache: this.store.select(selectDesdeCache),
    retomada: this.store.select(selectProgresoRestaurado),
    avance: this.avance$,
  });
  private hash: string | null = null;

  constructor(
    private router: Router,
    private route: ActivatedRoute,
    private detector: DetectorVehiculoService,
  ) { }

  ngOnInit(): void {
    // El hash es base64: si un "+" llegó sin codificar, el parser de URL lo convierte en espacio
    const hashUrl = this.route.snapshot.queryParamMap.get('id')?.trim().replace(/ /g, '+') || null;
    if (hashUrl) {
      guardarEnlace(hashUrl);
      // Se saca el link de la barra de direcciones (queda en el historial y en capturas de pantalla)
      this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
    }
    this.hash = hashUrl ?? leerEnlaceGuardado();

    combineLatest([this.store.select(selectHash), this.store.select(selectCarga)]).pipe(take(1)).subscribe(([hashActual, carga]) => {
      if (!this.hash) {
        this.store.dispatch(InspeccionActions.cargarEnlaceFailure({ codigo: 'LINK_INVALIDO' }));
      } else if (this.hash !== hashActual || carga !== 'lista') {
        this.store.dispatch(InspeccionActions.cargarEnlace({ hash: this.hash }));
      }
    });

    // El detector de vehículos (varios MB) se empieza a descargar apenas se abre el link
    if (this.hash) this.detector.cargar().catch(() => { /* se reintenta en la cámara */ });
  }

  protected reintentar(): void {
    if (this.hash) this.store.dispatch(InspeccionActions.cargarEnlace({ hash: this.hash }));
  }

  protected comenzar(): void {
    this.router.navigate(['/formulario']);
  }

  protected continuar(destino: string): void {
    this.router.navigate([destino]);
  }
}
