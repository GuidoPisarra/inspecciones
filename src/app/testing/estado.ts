import { initialState, reducer, State } from '../core/store/inspeccion/inspeccion.reducer';
import { InspeccionActions } from '../core/store/inspeccion/inspeccion.actions';
import { EstadoSubida, ImagenVehiculo } from '../features/components/camera-capture/models/ImagenVehiculo';
import { DATOS_ENLACE } from './datos-enlace.fixture';

/** Estado de la inspección con el link de prueba ya cargado (sin avance guardado) */
export function inspeccionLista(cambios: Partial<State> = {}): State {
  const cargada = reducer(initialState, InspeccionActions.cargarEnlaceSuccess({ datos: DATOS_ENLACE, desdeCache: false }));
  return { ...reducer(cargada, InspeccionActions.restaurarProgreso({ respuestas: null, imagenes: [], huboCorte: false })), ...cambios };
}

export function imagenDePrueba(toma: string, id = `img-${toma}`): ImagenVehiculo {
  return {
    id,
    toma,
    archivo: new File([new Uint8Array([0xff, 0xd8, 0xff])], `${toma}.jpg`, { type: 'image/jpeg' }),
    url: 'blob:prueba',
    deteccion: { clase: 'car', confianza: 91.5, ocupacion: 0.4 },
    calidad: { brillo: 120, nitidez: 200, oscura: false, borrosa: false },
    fecha: '2026-11-19T15:00:00.000Z',
    ubicacion: { latitud: -34.6, longitud: -58.4, precision: 12 },
    ancho: 1600,
    alto: 900,
  };
}

export function estadoRaiz(inspeccion: State = initialState, imagenes: ImagenVehiculo[] = [], subidas: Record<string, EstadoSubida> = {}) {
  return { inspeccion, imagenVehiculo: { imagenes, subidas } };
}
