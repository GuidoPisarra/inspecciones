import { ActionReducerMap } from '@ngrx/store';
import { imagenVehiculoFeatureName, State as ImagenVehiculoState, reducer as ImagenVehiculoReducer } from './reducers/imagen-vehiculo.reducer';
import { inspeccionFeatureName, State as InspeccionState, reducer as InspeccionReducer } from '../../../../core/store/inspeccion/inspeccion.reducer';

export interface RootState {
  [imagenVehiculoFeatureName]: ImagenVehiculoState;
  [inspeccionFeatureName]: InspeccionState;
}

const RootReducer: ActionReducerMap<RootState> = {
  [imagenVehiculoFeatureName]: ImagenVehiculoReducer,
  [inspeccionFeatureName]: InspeccionReducer,
};

export { RootReducer };
