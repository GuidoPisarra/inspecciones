import { createFeatureSelector, createSelector } from '@ngrx/store';
import { inspeccionFeatureName, State } from './inspeccion.reducer';
import { tomasVisibles } from '../../../features/components/camera-capture/models/tomas';

export const selectInspeccionState = createFeatureSelector<State>(inspeccionFeatureName);

export const selectHash = createSelector(selectInspeccionState, (s) => s.hash);
export const selectCarga = createSelector(selectInspeccionState, (s) => s.carga);
export const selectErrorEnlace = createSelector(selectInspeccionState, (s) => s.errorEnlace);
export const selectNumeroInspeccion = createSelector(selectInspeccionState, (s) => s.inspeccion);
export const selectPreguntas = createSelector(selectInspeccionState, (s) => s.preguntas);
export const selectRespuestas = createSelector(selectInspeccionState, (s) => s.respuestas);
export const selectEstadoEnvio = createSelector(selectInspeccionState, (s) => s.envio);
export const selectDesdeCache = createSelector(selectInspeccionState, (s) => s.desdeCache);
export const selectRestauracion = createSelector(selectInspeccionState, (s) => s.restauracion);
export const selectProgresoRestaurado = createSelector(selectInspeccionState, (s) => s.progresoRestaurado);

/** Tomas que corresponden según las respuestas (ej. la oblea de VTV solo si la tiene) */
export const selectTomas = createSelector(selectInspeccionState, (s) => tomasVisibles(s.tomas, s.respuestas));
