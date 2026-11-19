import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { ImagenVehiculo, LecturaPatente } from '../../models/ImagenVehiculo';


export const ImagenVehiculoActions = createActionGroup({
  source: 'ImagenVehiculo',
  events: {
    /** Agrega la foto de una toma (si ya había una para esa toma, la reemplaza) */
    'Agregar Imagen': props<{ imagen: ImagenVehiculo }>(),
    'Eliminar Imagen': props<{ id: string }>(),
    'Limpiar Imagenes': emptyProps(),

    'Subir Imagen': props<{ id: string }>(),
    'Subir Imagen Success': props<{ id: string }>(),
    'Subir Imagen Failure': props<{ id: string; error: string }>(),

    'Lectura Patente': props<{ id: string; lectura: LecturaPatente }>(),
  },
});
