import { createReducer, on } from '@ngrx/store';
import { DatosInspeccion } from '../../models/inspeccion';
import { InspeccionActions } from './inspeccion.actions';

export const inspeccionFeatureName = 'inspeccion';

/**
 * borrador: se puede editar.
 * enviando-datos / error-datos: envío de los datos del formulario.
 * datos-enviados: los datos llegaron; a partir de acá se suben las fotos.
 */
export type EstadoInspeccion = 'borrador' | 'enviando-datos' | 'error-datos' | 'datos-enviados';

export interface State {
  id: string | null;
  fechaInicio: string | null;
  datos: DatosInspeccion | null;
  estado: EstadoInspeccion;
  error: string | null;
}

export const initialState: State = {
  id: null,
  fechaInicio: null,
  datos: null,
  estado: 'borrador',
  error: null,
};

export const reducer = createReducer(
  initialState,
  on(InspeccionActions.iniciar, (_state, { id, fecha }) => ({
    ...initialState,
    id,
    fechaInicio: fecha,
  })),
  on(InspeccionActions.guardarDatos, (state, { datos }) => ({ ...state, datos })),
  on(InspeccionActions.enviar, (state) => ({ ...state, estado: 'enviando-datos' as const, error: null })),
  on(InspeccionActions.enviarSuccess, (state) => ({ ...state, estado: 'datos-enviados' as const })),
  on(InspeccionActions.enviarFailure, (state, { error }) => ({ ...state, estado: 'error-datos' as const, error })),
);
