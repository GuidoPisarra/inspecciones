import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { combineLatest, map, take } from 'rxjs';
import { selectDatosInspeccion, selectInspeccionId } from '../store/inspeccion/inspeccion.selectors';
import { selectTomasCompletas } from '../../features/components/camera-capture/store/selectors/imagen-vehiculo.selector';

/** El formulario solo se puede abrir después de tocar "Comenzar" en el inicio. */
export const inspeccionIniciadaGuard: CanActivateFn = () => {
  const store = inject(Store);
  const router = inject(Router);
  return store.select(selectInspeccionId).pipe(
    take(1),
    map((id) => (id ? true : router.createUrlTree(['/inicio'])))
  );
};

/** La cámara requiere los datos del formulario completos. */
export const datosCompletosGuard: CanActivateFn = () => {
  const store = inject(Store);
  const router = inject(Router);
  return combineLatest([store.select(selectInspeccionId), store.select(selectDatosInspeccion)]).pipe(
    take(1),
    map(([id, datos]) => {
      if (!id) return router.createUrlTree(['/inicio']);
      return datos ? true : router.createUrlTree(['/formulario']);
    })
  );
};

/** La revisión requiere los datos y todas las fotos. */
export const fotosCompletasGuard: CanActivateFn = () => {
  const store = inject(Store);
  const router = inject(Router);
  return combineLatest([
    store.select(selectInspeccionId),
    store.select(selectDatosInspeccion),
    store.select(selectTomasCompletas),
  ]).pipe(
    take(1),
    map(([id, datos, completas]) => {
      if (!id) return router.createUrlTree(['/inicio']);
      if (!datos) return router.createUrlTree(['/formulario']);
      return completas ? true : router.createUrlTree(['/camera-capture']);
    })
  );
};
