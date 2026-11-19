import { Injectable } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Action, Store } from '@ngrx/store';
import { Observable, of } from 'rxjs';
import { catchError, map, mergeMap, withLatestFrom } from 'rxjs/operators';
import { ImagenVehiculoService } from '../../../../../core/services/imagen-vehiculo.service';
import { selectInspeccionId } from '../../../../../core/store/inspeccion/inspeccion.selectors';
import { mensajeError } from '../../../../../core/utils/errores';
import { ImagenVehiculoActions } from '../actions/imagen-vehiculo.actions';
import { selectImagenVehiculoState } from '../selectors/imagen-vehiculo.selector';

/** Cantidad de fotos que se suben en paralelo */
const SUBIDAS_EN_PARALELO = 2;

@Injectable()
export class ImagenVehiculoEffects {

  subirImagen$: Observable<Action>;

  constructor(
    private actions$: Actions,
    private store: Store,
    private _imagenVehiculoService: ImagenVehiculoService,
  ) {

    this.subirImagen$ = createEffect(() =>
      this.actions$.pipe(
        ofType(ImagenVehiculoActions.subirImagen),
        withLatestFrom(this.store.select(selectImagenVehiculoState), this.store.select(selectInspeccionId)),
        mergeMap(([{ id }, state, inspeccionId]) => {
          const imagen = state.imagenes.find((i) => i.id === id);
          if (!imagen || !inspeccionId) {
            return of(ImagenVehiculoActions.subirImagenFailure({ id, error: 'La foto ya no existe.' }));
          }
          return this._imagenVehiculoService.subirImagen(inspeccionId, imagen, state.patentes[id] ?? null).pipe(
            map(() => ImagenVehiculoActions.subirImagenSuccess({ id })),
            catchError((error) => of(ImagenVehiculoActions.subirImagenFailure({ id, error: mensajeError(error) })))
          );
        }, SUBIDAS_EN_PARALELO)
      )
    );
  }
}
