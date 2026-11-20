import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { ImagenVehiculo } from '../../models/ImagenVehiculo';
import { ErrorEnvio } from '../../../../../core/utils/errores';


export const ImagenVehiculoActions = createActionGroup({
  source: 'ImagenVehiculo',
  events: {
    /** Agrega la foto de una toma (si ya había una para esa toma, la reemplaza) */
    'Agregar Imagen': props<{ imagen: ImagenVehiculo }>(),
    'Eliminar Imagen': props<{ id: string }>(),
    'Limpiar Imagenes': emptyProps(),

    /** Subida al backend apenas se acepta la foto (modo por-foto) */
    'Subir Imagen': props<{ id: string }>(),
    'Subir Imagen Success': props<{ id: string }>(),
    'Subir Imagen Failure': props<{ id: string; error: ErrorEnvio }>(),
  },
});
