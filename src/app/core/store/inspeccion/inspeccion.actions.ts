import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { DatosInspeccion } from '../../models/inspeccion';

export const InspeccionActions = createActionGroup({
  source: 'Inspeccion',
  events: {
    'Iniciar': props<{ id: string; fecha: string }>(),
    'Guardar Datos': props<{ datos: DatosInspeccion }>(),
    'Enviar': emptyProps(),
    'Enviar Success': emptyProps(),
    'Enviar Failure': props<{ error: string }>(),
  },
});
