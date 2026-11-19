import { Injectable } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Action, Store } from '@ngrx/store';
import { from, Observable, of } from 'rxjs';
import { catchError, exhaustMap, map, mergeMap, withLatestFrom } from 'rxjs/operators';
import { ImagenVehiculoService } from '../../services/imagen-vehiculo.service';
import { mensajeError } from '../../utils/errores';
import { InspeccionActions } from './inspeccion.actions';
import { selectInspeccionState } from './inspeccion.selectors';
import { ImagenVehiculoActions } from '../../../features/components/camera-capture/store/actions/imagen-vehiculo.actions';
import { selectEstadosSubida, selectImagenVehiculo } from '../../../features/components/camera-capture/store/selectors/imagen-vehiculo.selector';

@Injectable()
export class InspeccionEffects {

  enviar$: Observable<Action>;
  subirFotos$: Observable<Action>;

  constructor(
    private actions$: Actions,
    private store: Store,
    private api: ImagenVehiculoService,
  ) {

    // 1) Se envían los datos del formulario
    this.enviar$ = createEffect(() =>
      this.actions$.pipe(
        ofType(InspeccionActions.enviar),
        withLatestFrom(this.store.select(selectInspeccionState)),
        exhaustMap(([, inspeccion]) => {
          if (!inspeccion.id || !inspeccion.datos) {
            return of(InspeccionActions.enviarFailure({ error: 'Faltan los datos de la inspección.' }));
          }
          return this.api.enviarDatos(inspeccion.id, inspeccion.datos, inspeccion.fechaInicio).pipe(
            map(() => InspeccionActions.enviarSuccess()),
            catchError((error) => of(InspeccionActions.enviarFailure({ error: mensajeError(error) })))
          );
        })
      )
    );

    // 2) Si los datos llegaron, se suben todas las fotos que todavía no se subieron
    this.subirFotos$ = createEffect(() =>
      this.actions$.pipe(
        ofType(InspeccionActions.enviarSuccess),
        withLatestFrom(this.store.select(selectImagenVehiculo), this.store.select(selectEstadosSubida)),
        mergeMap(([, imagenes, estados]) =>
          from(
            imagenes
              .filter((imagen) => estados[imagen.id] !== 'subida')
              .map((imagen) => ImagenVehiculoActions.subirImagen({ id: imagen.id }))
          )
        )
      )
    );
  }
}
