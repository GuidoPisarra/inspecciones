import { createFeatureSelector, createSelector } from '@ngrx/store';
import { inspeccionFeatureName, State } from './inspeccion.reducer';

export const selectInspeccionState = createFeatureSelector<State>(inspeccionFeatureName);

export const selectInspeccionId = createSelector(selectInspeccionState, (s) => s.id);
export const selectDatosInspeccion = createSelector(selectInspeccionState, (s) => s.datos);
export const selectEstadoInspeccion = createSelector(selectInspeccionState, (s) => s.estado);
export const selectErrorInspeccion = createSelector(selectInspeccionState, (s) => s.error);
