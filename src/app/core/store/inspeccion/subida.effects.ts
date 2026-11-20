import { Inject, Injectable } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Action, Store } from '@ngrx/store';
import { EMPTY, from, Observable, of } from 'rxjs';
import { catchError, exhaustMap, filter, groupBy, map, mergeMap, switchMap, withLatestFrom } from 'rxjs/operators';
import { InspeccionApiService } from '../../services/inspeccion-api.service';
import { ConexionService } from '../../services/conexion.service';
import { ErrorEnvio } from '../../utils/errores';
import { MODO_ENVIO, ModoEnvio } from '../../utils/modo-envio';
import { InspeccionActions } from './inspeccion.actions';
import { selectEstadoEnvio, selectHash } from './inspeccion.selectors';
import { ImagenVehiculoActions } from '../../../features/components/camera-capture/store/actions/imagen-vehiculo.actions';
import {
  selectImagenVehiculo,
  selectSubidas,
} from '../../../features/components/camera-capture/store/selectors/imagen-vehiculo.selector';

/**
 * Modo por-foto: cada foto se sube apenas se acepta, mientras el asegurado sigue con las demás.
 * Al confirmar (InspeccionEffects.enviar$) solo quedan por subir las que hayan fallado.
 */
@Injectable()
export class SubidaEffects {

  subirAlAceptar$: Observable<Action>;
  subirRestauradas$: Observable<Action>;
  subir$: Observable<Action>;
  reintentarAlVolverLaConexion$: Observable<Action>;

  constructor(
    private actions$: Actions,
    private store: Store,
    private api: InspeccionApiService,
    private conexion: ConexionService,
    @Inject(MODO_ENVIO) private modo: ModoEnvio,
  ) {
    const porFoto = () => this.modo === 'por-foto';

    this.subirAlAceptar$ = createEffect(() =>
      this.actions$.pipe(
        ofType(ImagenVehiculoActions.agregarImagen),
        filter(porFoto),
        map(({ imagen }) => ImagenVehiculoActions.subirImagen({ id: imagen.id }))
      )
    );

    // Al retomar, se vuelven a subir: el backend descarta las que ya tenía (mismo id de foto)
    this.subirRestauradas$ = createEffect(() =>
      this.actions$.pipe(
        ofType(InspeccionActions.restaurarProgreso),
        filter(porFoto),
        withLatestFrom(this.store.select(selectEstadoEnvio)),
        filter(([, envio]) => envio !== 'enviada'),
        switchMap(([{ imagenes }]) => from(imagenes.map((imagen) => ImagenVehiculoActions.subirImagen({ id: imagen.id }))))
      )
    );

    this.subir$ = createEffect(() =>
      this.actions$.pipe(
        ofType(ImagenVehiculoActions.subirImagen),
        withLatestFrom(this.store.select(selectHash), this.store.select(selectImagenVehiculo)),
        // Una subida a la vez por foto (si se pide de nuevo mientras sube, se ignora)
        groupBy(([{ id }]) => id),
        mergeMap((porFotoId) =>
          porFotoId.pipe(
            exhaustMap(([{ id }, hash, imagenes]) => {
              const imagen = imagenes.find((i) => i.id === id);
              if (!imagen || !hash) return EMPTY;
              return this.api.subirFoto(hash, imagen).pipe(
                map(() => ImagenVehiculoActions.subirImagenSuccess({ id })),
                catchError((error: ErrorEnvio) => of(ImagenVehiculoActions.subirImagenFailure({ id, error })))
              );
            })
          )
        )
      )
    );

    this.reintentarAlVolverLaConexion$ = createEffect(() =>
      this.conexion.volvio$.pipe(
        filter(porFoto),
        withLatestFrom(this.store.select(selectImagenVehiculo), this.store.select(selectSubidas)),
        switchMap(([, imagenes, subidas]) =>
          from(imagenes.filter((imagen) => subidas[imagen.id] === 'error').map((imagen) => ImagenVehiculoActions.subirImagen({ id: imagen.id })))
        )
      )
    );
  }
}
