import { createFeatureSelector, createSelector } from '@ngrx/store';
import * as fromImagenVehiculo from '../reducers/imagen-vehiculo.reducer';
import { ImagenVehiculo } from '../../models/ImagenVehiculo';
import { selectTomas } from '../../../../../core/store/inspeccion/inspeccion.selectors';

export const selectImagenVehiculoState = createFeatureSelector<fromImagenVehiculo.State>(
  fromImagenVehiculo.imagenVehiculoFeatureName
);

export const selectImagenVehiculo = createSelector(selectImagenVehiculoState, (state) => state.imagenes);

export const selectImagenesPorToma = createSelector(
  selectImagenVehiculoState,
  (state) => {
    const porToma: Record<string, ImagenVehiculo> = {};
    state.imagenes.forEach((imagen) => (porToma[imagen.toma] = imagen));
    return porToma;
  }
);

export const selectSubidas = createSelector(selectImagenVehiculoState, (state) => state.subidas);

/** Hay foto para todas las tomas que corresponden */
export const selectTomasCompletas = createSelector(
  selectTomas,
  selectImagenesPorToma,
  (tomas, porToma) => tomas.length > 0 && tomas.every((toma) => !!porToma[toma.id])
);
