import { createReducer, on } from '@ngrx/store';
import { EstadoSubida, ImagenVehiculo, LecturaPatente } from '../../models/ImagenVehiculo';
import { ImagenVehiculoActions } from '../actions/imagen-vehiculo.actions';
import { InspeccionActions } from '../../../../../core/store/inspeccion/inspeccion.actions';


export const imagenVehiculoFeatureName = 'imagenVehiculo';

export interface State {
  imagenes: ImagenVehiculo[];
  /** estado de subida por id de imagen */
  estados: Record<string, EstadoSubida>;
  /** mensaje de error de subida por id de imagen */
  errores: Record<string, string>;
  /** lectura de patente por id de imagen */
  patentes: Record<string, LecturaPatente>;
}

export const initialState: State = {
  imagenes: [],
  estados: {},
  errores: {},
  patentes: {},
};

function sin<T>(registro: Record<string, T>, ids: string[]): Record<string, T> {
  const copia = { ...registro };
  ids.forEach((id) => delete copia[id]);
  return copia;
}

function existe(state: State, id: string): boolean {
  return state.imagenes.some((imagen) => imagen.id === id);
}

export const reducer = createReducer(
  initialState,
  on(ImagenVehiculoActions.agregarImagen, (state, { imagen }) => {
    const reemplazadas = state.imagenes.filter((i) => i.toma === imagen.toma).map((i) => i.id);
    return {
      imagenes: [...state.imagenes.filter((i) => i.toma !== imagen.toma), imagen],
      estados: { ...sin(state.estados, reemplazadas), [imagen.id]: 'pendiente' as EstadoSubida },
      errores: sin(state.errores, reemplazadas),
      patentes: sin(state.patentes, reemplazadas),
    };
  }),
  on(ImagenVehiculoActions.eliminarImagen, (state, { id }) => ({
    imagenes: state.imagenes.filter((i) => i.id !== id),
    estados: sin(state.estados, [id]),
    errores: sin(state.errores, [id]),
    patentes: sin(state.patentes, [id]),
  })),
  on(ImagenVehiculoActions.limpiarImagenes, InspeccionActions.iniciar, () => initialState),

  on(ImagenVehiculoActions.subirImagen, (state, { id }) =>
    existe(state, id) ? { ...state, estados: { ...state.estados, [id]: 'subiendo' as EstadoSubida }, errores: sin(state.errores, [id]) } : state
  ),
  on(ImagenVehiculoActions.subirImagenSuccess, (state, { id }) =>
    existe(state, id) ? { ...state, estados: { ...state.estados, [id]: 'subida' as EstadoSubida } } : state
  ),
  on(ImagenVehiculoActions.subirImagenFailure, (state, { id, error }) =>
    existe(state, id)
      ? { ...state, estados: { ...state.estados, [id]: 'error' as EstadoSubida }, errores: { ...state.errores, [id]: error } }
      : state
  ),

  on(ImagenVehiculoActions.lecturaPatente, (state, { id, lectura }) =>
    existe(state, id) ? { ...state, patentes: { ...state.patentes, [id]: lectura } } : state
  ),
);
