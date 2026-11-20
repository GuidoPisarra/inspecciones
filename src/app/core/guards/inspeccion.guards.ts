import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { combineLatest, map, take } from 'rxjs';
import { selectCarga, selectEstadoEnvio, selectRespuestas } from '../store/inspeccion/inspeccion.selectors';
import { selectTomasCompletas } from '../../features/components/camera-capture/store/selectors/imagen-vehiculo.selector';

/** El formulario solo se puede abrir con un link válido y antes de enviar. */
export const inspeccionIniciadaGuard: CanActivateFn = () => {
  const store = inject(Store);
  const router = inject(Router);
  return combineLatest([store.select(selectCarga), store.select(selectEstadoEnvio)]).pipe(
    take(1),
    map(([carga, envio]) => {
      if (carga !== 'lista') return router.createUrlTree(['/inicio']);
      return envio === 'enviada' ? router.createUrlTree(['/finish']) : true;
    })
  );
};

/** La cámara requiere las preguntas respondidas. */
export const datosCompletosGuard: CanActivateFn = () => {
  const store = inject(Store);
  const router = inject(Router);
  return combineLatest([store.select(selectCarga), store.select(selectRespuestas), store.select(selectEstadoEnvio)]).pipe(
    take(1),
    map(([carga, respuestas, envio]) => {
      if (carga !== 'lista') return router.createUrlTree(['/inicio']);
      if (envio === 'enviada') return router.createUrlTree(['/finish']);
      return respuestas ? true : router.createUrlTree(['/formulario']);
    })
  );
};

/** La revisión requiere las respuestas y todas las fotos. */
export const fotosCompletasGuard: CanActivateFn = () => {
  const store = inject(Store);
  const router = inject(Router);
  return combineLatest([
    store.select(selectCarga),
    store.select(selectRespuestas),
    store.select(selectTomasCompletas),
    store.select(selectEstadoEnvio),
  ]).pipe(
    take(1),
    map(([carga, respuestas, completas, envio]) => {
      if (carga !== 'lista') return router.createUrlTree(['/inicio']);
      if (envio === 'enviada') return true;
      if (!respuestas) return router.createUrlTree(['/formulario']);
      return completas ? true : router.createUrlTree(['/camera-capture']);
    })
  );
};
