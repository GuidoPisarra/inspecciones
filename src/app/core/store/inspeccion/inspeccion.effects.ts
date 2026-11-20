import { Inject, Injectable } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Action, Store } from '@ngrx/store';
import { concat, defer, from, Observable, of, timer } from 'rxjs';
import { catchError, concatMap, exhaustMap, filter, map, switchMap, takeUntil, withLatestFrom } from 'rxjs/operators';
import { CodigoEnlace, Pregunta, Respuestas } from '../../models/inspeccion';
import { FotoParaEnviar, InspeccionApiService } from '../../services/inspeccion-api.service';
import { ConexionService } from '../../services/conexion.service';
import { PersistenciaService } from '../../services/persistencia.service';
import { ErrorEnvio } from '../../utils/errores';
import { ESPERA_REINTENTO_MS, esperaCreciente, MAX_REINTENTOS } from '../../utils/reintentos';
import { MODO_ENVIO, ModoEnvio } from '../../utils/modo-envio';
import { InspeccionActions } from './inspeccion.actions';
import { selectInspeccionState, selectTomas } from './inspeccion.selectors';
import { EstadoSubida } from '../../../features/components/camera-capture/models/ImagenVehiculo';
import { ImagenVehiculoActions } from '../../../features/components/camera-capture/store/actions/imagen-vehiculo.actions';
import {
  selectImagenesPorToma,
  selectSubidas,
} from '../../../features/components/camera-capture/store/selectors/imagen-vehiculo.selector';

/** Con estos errores se puede seguir con la copia guardada en el celular */
const SIN_RESPUESTA_DEL_SERVIDOR: CodigoEnlace[] = ['SIN_CONEXION', 'ERROR'];

@Injectable()
export class InspeccionEffects {

  cargarEnlace$: Observable<Action>;
  enviar$: Observable<Action>;
  reintentarConEspera$: Observable<Action>;
  reintentarAlVolverLaConexion$: Observable<Action>;

  constructor(
    private actions$: Actions,
    private store: Store,
    private api: InspeccionApiService,
    private persistencia: PersistenciaService,
    private conexion: ConexionService,
    @Inject(ESPERA_REINTENTO_MS) private esperaReintento: number,
    @Inject(MODO_ENVIO) private modo: ModoEnvio,
  ) {

    this.cargarEnlace$ = createEffect(() =>
      this.actions$.pipe(
        ofType(InspeccionActions.cargarEnlace),
        switchMap(({ hash }) =>
          this.api.solicitarDatos(hash).pipe(
            map((datos) => InspeccionActions.cargarEnlaceSuccess({ datos, desdeCache: false })),
            catchError((codigo: CodigoEnlace) => {
              if (!SIN_RESPUESTA_DEL_SERVIDOR.includes(codigo)) return of(InspeccionActions.cargarEnlaceFailure({ codigo }));
              // Sin señal: si ya se había abierto este link, se sigue con lo guardado
              return from(this.persistencia.leer(hash)).pipe(
                map((guardado) => guardado?.inspeccion.datos
                  ? InspeccionActions.cargarEnlaceSuccess({ datos: guardado.inspeccion.datos, desdeCache: true })
                  : InspeccionActions.cargarEnlaceFailure({ codigo }))
              );
            })
          )
        )
      )
    );

    this.enviar$ = createEffect(() =>
      this.actions$.pipe(
        ofType(InspeccionActions.enviar, InspeccionActions.reintentoAutomatico),
        withLatestFrom(
          this.store.select(selectInspeccionState),
          this.store.select(selectTomas),
          this.store.select(selectImagenesPorToma),
          this.store.select(selectSubidas),
        ),
        exhaustMap(([, estado, tomas, porToma, subidas]) => {
          const fotos: FotoParaEnviar[] = tomas
            .filter((toma) => !!porToma[toma.id])
            .map((toma) => ({ toma, imagen: porToma[toma.id]! }));

          if (!estado.hash || !estado.inspeccion || !estado.rama || !estado.respuestas || fotos.length !== tomas.length) {
            return of(InspeccionActions.enviarFailure({ error: { codigo: 'ERROR', idError: null } }));
          }

          if (this.modo === 'por-foto') {
            return this.subirFaltantesYConfirmar(estado.hash, fotos, subidas, estado.preguntas, estado.respuestas);
          }

          return this.api.grabarInspeccion({
            inspeccion: estado.inspeccion,
            rama: estado.rama,
            preguntas: estado.preguntas,
            respuestas: estado.respuestas,
            fotos,
          }).pipe(
            map((evento) => evento.tipo === 'progreso'
              ? InspeccionActions.enviarProgreso({ porcentaje: evento.porcentaje })
              : InspeccionActions.enviarSuccess({ dudosa: false })),
            catchError((error: ErrorEnvio) =>
              // Si un intento anterior se cortó y ahora el link ya no está activo, lo más probable
              // es que ese intento haya llegado y el backend haya cerrado el link.
              of(estado.huboCorte && error.codigo === 'LINK_NO_ENCONTRADO'
                ? InspeccionActions.enviarSuccess({ dudosa: true })
                : InspeccionActions.enviarFailure({ error }))
            )
          );
        })
      )
    );

    // Si el envío se cortó, se reintenta solo con espera creciente (hasta MAX_REINTENTOS veces seguidas)
    this.reintentarConEspera$ = createEffect(() =>
      this.actions$.pipe(
        ofType(InspeccionActions.enviarFailure),
        withLatestFrom(this.store.select(selectInspeccionState)),
        filter(([{ error }, estado]) => error.codigo === 'SIN_CONEXION' && estado.reintentosAutomaticos < MAX_REINTENTOS),
        switchMap(([, estado]) =>
          timer(esperaCreciente(this.esperaReintento, estado.reintentosAutomaticos + 1)).pipe(
            // Si el usuario reintenta antes (o vuelve la conexión), no se duplica
            takeUntil(this.actions$.pipe(ofType(InspeccionActions.enviar, InspeccionActions.reintentoAutomatico, InspeccionActions.cargarEnlace))),
            map(() => InspeccionActions.reintentoAutomatico())
          )
        )
      )
    );

    // Cuando vuelve la conexión, se reintenta un envío que se había cortado
    this.reintentarAlVolverLaConexion$ = createEffect(() =>
      this.conexion.volvio$.pipe(
        withLatestFrom(this.store.select(selectInspeccionState)),
        filter(([, estado]) => estado.envio === 'error' && estado.errorEnvio?.codigo === 'SIN_CONEXION'),
        map(() => InspeccionActions.reintentoAutomatico())
      )
    );
  }

  /**
   * Modo por-foto: sube (de a una) las fotos que todavía no llegaron y confirma.
   * Todo es idempotente en el backend, así que un reintento no duplica nada.
   */
  private subirFaltantesYConfirmar(
    hash: string,
    fotos: FotoParaEnviar[],
    subidas: Record<string, EstadoSubida>,
    preguntas: Pregunta[],
    respuestas: Respuestas,
  ): Observable<Action> {
    const faltantes = fotos.filter(({ imagen }) => subidas[imagen.id] !== 'subida');
    const pasos = fotos.length + 1;
    const porcentaje = (hechos: number) => Math.round((hechos / pasos) * 100);

    return concat(
      of(InspeccionActions.enviarProgreso({ porcentaje: porcentaje(fotos.length - faltantes.length) })),
      from(faltantes).pipe(
        concatMap(({ imagen }, i) =>
          this.api.subirFoto(hash, imagen).pipe(
            concatMap(() => [
              ImagenVehiculoActions.subirImagenSuccess({ id: imagen.id }),
              InspeccionActions.enviarProgreso({ porcentaje: porcentaje(fotos.length - faltantes.length + i + 1) }),
            ])
          )
        )
      ),
      // Recién cuando terminaron las subidas
      defer(() => this.api.confirmar(hash, preguntas, respuestas)).pipe(map(() => InspeccionActions.enviarSuccess({ dudosa: false })))
    ).pipe(
      catchError((error: ErrorEnvio) => of(InspeccionActions.enviarFailure({ error })))
    );
  }
}
