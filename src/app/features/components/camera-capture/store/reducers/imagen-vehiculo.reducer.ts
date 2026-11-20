import { createReducer, on } from '@ngrx/store';
import { EstadoSubida, ImagenVehiculo } from '../../models/ImagenVehiculo';
import { ImagenVehiculoActions } from '../actions/imagen-vehiculo.actions';
import { InspeccionActions } from '../../../../../core/store/inspeccion/inspeccion.actions';


export const imagenVehiculoFeatureName = 'imagenVehiculo';

export interface State {
  imagenes: ImagenVehiculo[];
  /** Estado de la subida al backend por id de foto (modo por-foto) */
  subidas: Record<string, EstadoSubida>;
}

export const initialState: State = {
  imagenes: [],
  subidas: {},
};

function conSubida(state: State, id: string, estado: EstadoSubida): State {
  return state.imagenes.some((i) => i.id === id) ? { ...state, subidas: { ...state.subidas, [id]: estado } } : state;
}

export const reducer = createReducer(
  initialState,
  on(ImagenVehiculoActions.agregarImagen, (state, { imagen }) => ({
    imagenes: [...state.imagenes.filter((i) => i.toma !== imagen.toma), imagen],
    subidas: { ...state.subidas, [imagen.id]: 'pendiente' as EstadoSubida },
  })),
  on(ImagenVehiculoActions.eliminarImagen, (state, { id }) => ({
    ...state,
    imagenes: state.imagenes.filter((i) => i.id !== id),
  })),
  // Al abrir un link se empieza de cero y después se recupera lo guardado en el celular
  on(ImagenVehiculoActions.limpiarImagenes, InspeccionActions.cargarEnlace, () => initialState),
  on(InspeccionActions.restaurarProgreso, (state, { imagenes }) => (imagenes.length > 0 ? { imagenes, subidas: {} } : state)),

  on(ImagenVehiculoActions.subirImagen, (state, { id }) => conSubida(state, id, 'subiendo')),
  on(ImagenVehiculoActions.subirImagenSuccess, (state, { id }) => conSubida(state, id, 'subida')),
  on(ImagenVehiculoActions.subirImagenFailure, (state, { id }) => conSubida(state, id, 'error')),
);
