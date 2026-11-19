import { createFeatureSelector, createSelector } from '@ngrx/store';
import * as fromImagenVehiculo from '../reducers/imagen-vehiculo.reducer';
import { ImagenVehiculo } from '../../models/ImagenVehiculo';
import { TomaId, TOMAS } from '../../models/tomas';
import { selectEstadoInspeccion } from '../../../../../core/store/inspeccion/inspeccion.selectors';

export const selectImagenVehiculoState = createFeatureSelector<fromImagenVehiculo.State>(
  fromImagenVehiculo.imagenVehiculoFeatureName
);

const ordenToma = (toma: TomaId) => TOMAS.findIndex((t) => t.id === toma);

/** Imágenes ordenadas según el orden de las tomas */
export const selectImagenVehiculo = createSelector(
  selectImagenVehiculoState,
  (state) => [...state.imagenes].sort((a, b) => ordenToma(a.toma) - ordenToma(b.toma))
);

export const selectImagenesPorToma = createSelector(
  selectImagenVehiculoState,
  (state) => {
    const porToma: Partial<Record<TomaId, ImagenVehiculo>> = {};
    state.imagenes.forEach((imagen) => (porToma[imagen.toma] = imagen));
    return porToma;
  }
);

export const selectTomasCompletas = createSelector(
  selectImagenesPorToma,
  (porToma) => TOMAS.every((toma) => !!porToma[toma.id])
);

export const selectEstadosSubida = createSelector(selectImagenVehiculoState, (state) => state.estados);
export const selectErroresSubida = createSelector(selectImagenVehiculoState, (state) => state.errores);
export const selectLecturasPatente = createSelector(selectImagenVehiculoState, (state) => state.patentes);

export const selectResumenEnvio = createSelector(
  selectImagenVehiculoState,
  selectEstadoInspeccion,
  (state, estadoInspeccion) => {
    const estados = state.imagenes.map((imagen) => state.estados[imagen.id]);
    const total = estados.length;
    const subidas = estados.filter((e) => e === 'subida').length;
    const errores = estados.filter((e) => e === 'error').length;
    const subiendo = estados.filter((e) => e === 'subiendo').length;
    return {
      total,
      subidas,
      errores,
      subiendo,
      enviada: estadoInspeccion === 'datos-enviados' && total > 0 && subidas === total,
    };
  }
);
