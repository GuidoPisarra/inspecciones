import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { CodigoEnlace, DatosEnlace, Respuestas } from '../../models/inspeccion';
import { ErrorEnvio } from '../../utils/errores';
import { ImagenVehiculo } from '../../../features/components/camera-capture/models/ImagenVehiculo';

export const InspeccionActions = createActionGroup({
  source: 'Inspeccion',
  events: {
    /** Valida el link (hash recibido en ?id=) y trae etapas y preguntas */
    'Cargar Enlace': props<{ hash: string }>(),
    /** desdeCache: no hubo conexión y se usó la copia guardada en el celular */
    'Cargar Enlace Success': props<{ datos: DatosEnlace; desdeCache: boolean }>(),
    'Cargar Enlace Failure': props<{ codigo: CodigoEnlace }>(),
    /** Lo que se había guardado en el celular para este link (vacío si no había nada) */
    'Restaurar Progreso': props<{ respuestas: Respuestas | null; imagenes: ImagenVehiculo[]; huboCorte: boolean }>(),

    'Guardar Respuestas': props<{ respuestas: Respuestas }>(),

    'Enviar': emptyProps(),
    /** Reintento del envío sin intervención del usuario (espera creciente o vuelta de la conexión) */
    'Reintento Automatico': emptyProps(),
    'Enviar Progreso': props<{ porcentaje: number }>(),
    /** dudosa: el backend ya no encuentra el link activo después de un corte (probablemente llegó el primer intento) */
    'Enviar Success': props<{ dudosa: boolean }>(),
    'Enviar Failure': props<{ error: ErrorEnvio }>(),
  },
});
