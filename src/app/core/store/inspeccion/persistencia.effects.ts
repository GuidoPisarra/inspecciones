import { Injectable } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Action, Store } from '@ngrx/store';
import { from, Observable } from 'rxjs';
import { concatMap, map, switchMap, withLatestFrom } from 'rxjs/operators';
import { PersistenciaService } from '../../services/persistencia.service';
import { InspeccionActions } from './inspeccion.actions';
import { State } from './inspeccion.reducer';
import { selectInspeccionState } from './inspeccion.selectors';
import { ImagenVehiculoActions } from '../../../features/components/camera-capture/store/actions/imagen-vehiculo.actions';
import { ImagenVehiculo } from '../../../features/components/camera-capture/models/ImagenVehiculo';

/** Codigos con los que el link ya no sirve: lo guardado se descarta */
const LINK_TERMINADO = ['LINK_INVALIDO', 'LINK_USADO', 'LINK_VENCIDO'];

/**
 * Sincroniza el avance de la inspección con IndexedDB (ver PersistenciaService):
 * al abrir el link restaura lo guardado y después guarda cada cambio.
 */
@Injectable()
export class PersistenciaEffects {

  restaurar$: Observable<Action>;
  guardar$: Observable<unknown>;

  constructor(
    private actions$: Actions,
    private store: Store,
    private persistencia: PersistenciaService,
  ) {

    this.restaurar$ = createEffect(() =>
      this.actions$.pipe(
        ofType(InspeccionActions.cargarEnlaceSuccess),
        withLatestFrom(this.store.select(selectInspeccionState)),
        switchMap(([{ datos, desdeCache }, estado]) => from((async () => {
          const hash = estado.hash ?? '';
          const guardado = await this.persistencia.leer(hash);
          if (!desdeCache) await this.persistencia.guardarInspeccion(hash, { datos });
          this.persistencia.purgarViejas();
          return guardado;
        })()).pipe(
          map((guardado) => InspeccionActions.restaurarProgreso({
            respuestas: guardado?.inspeccion.respuestas ?? null,
            imagenes: (guardado?.imagenes ?? []).map((imagen): ImagenVehiculo => ({ ...imagen, url: URL.createObjectURL(imagen.archivo) })),
            huboCorte: !!guardado && (guardado.inspeccion.huboCorte || guardado.inspeccion.envioEnCurso),
          }))
        ))
      )
    );

    // Las escrituras se encadenan (concatMap) para que se apliquen en el orden en que pasaron
    this.guardar$ = createEffect(() =>
      this.actions$.pipe(
        ofType(
          InspeccionActions.guardarRespuestas,
          ImagenVehiculoActions.agregarImagen,
          ImagenVehiculoActions.eliminarImagen,
          ImagenVehiculoActions.limpiarImagenes,
          InspeccionActions.enviar,
          InspeccionActions.reintentoAutomatico,
          InspeccionActions.enviarFailure,
          InspeccionActions.enviarSuccess,
          InspeccionActions.cargarEnlaceFailure,
        ),
        withLatestFrom(this.store.select(selectInspeccionState)),
        concatMap(([accion, estado]) => from(this.persistir(accion, estado)))
      ),
      { dispatch: false }
    );
  }

  private async persistir(accion: Action, estado: State): Promise<void> {
    const hash = estado.hash;
    if (!hash) return;

    if (InspeccionActions.guardarRespuestas.type === accion.type) {
      const { respuestas } = accion as ReturnType<typeof InspeccionActions.guardarRespuestas>;
      await this.persistencia.guardarInspeccion(hash, { respuestas });
    } else if (ImagenVehiculoActions.agregarImagen.type === accion.type) {
      await this.persistencia.guardarFoto(hash, (accion as ReturnType<typeof ImagenVehiculoActions.agregarImagen>).imagen);
    } else if (ImagenVehiculoActions.eliminarImagen.type === accion.type) {
      await this.persistencia.borrarFoto((accion as ReturnType<typeof ImagenVehiculoActions.eliminarImagen>).id);
    } else if (ImagenVehiculoActions.limpiarImagenes.type === accion.type) {
      await this.persistencia.borrarFotos(hash);
    } else if (InspeccionActions.enviar.type === accion.type || InspeccionActions.reintentoAutomatico.type === accion.type) {
      // Si la página se cierra durante el envío, al volver no sabemos si llegó
      await this.persistencia.guardarInspeccion(hash, { envioEnCurso: true });
    } else if (InspeccionActions.enviarFailure.type === accion.type) {
      await this.persistencia.guardarInspeccion(hash, { envioEnCurso: false, huboCorte: estado.huboCorte });
    } else if (InspeccionActions.enviarSuccess.type === accion.type) {
      await this.persistencia.borrar(hash);
    } else if (InspeccionActions.cargarEnlaceFailure.type === accion.type) {
      const { codigo } = accion as ReturnType<typeof InspeccionActions.cargarEnlaceFailure>;
      if (LINK_TERMINADO.includes(codigo)) await this.persistencia.borrar(hash);
    }
  }
}
