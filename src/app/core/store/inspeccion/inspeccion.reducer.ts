import { createReducer, on } from '@ngrx/store';
import { armarPregunta, CodigoEnlace, Pregunta, Respuestas } from '../../models/inspeccion';
import { ErrorEnvio } from '../../utils/errores';
import { armarTomas, Toma } from '../../../features/components/camera-capture/models/tomas';
import { InspeccionActions } from './inspeccion.actions';

export const inspeccionFeatureName = 'inspeccion';

export type EstadoCarga = 'inicial' | 'cargando' | 'lista' | 'error';

/**
 * borrador: se puede editar.
 * enviando / error: envío a /api/grabar_inspeccion.
 * enviada: el backend confirmó el envío (o lo damos por recibido, ver envioDudoso).
 */
export type EstadoEnvio = 'borrador' | 'enviando' | 'error' | 'enviada';

export interface State {
  /** hash del link (?id=) */
  hash: string | null;
  carga: EstadoCarga;
  errorEnlace: CodigoEnlace | null;
  inspeccion: string | null;
  rama: string | null;
  /** todas las tomas de la rama, en orden (las visibles dependen de las respuestas) */
  tomas: Toma[];
  preguntas: Pregunta[];
  respuestas: Respuestas | null;
  fechaInicio: string | null;
  /** Los datos del link vienen de la copia guardada en el celular (no hubo conexión al abrirlo) */
  desdeCache: boolean;
  /** pendiente hasta que se revisa si había avance guardado en el celular */
  restauracion: 'pendiente' | 'lista';
  /** Se recuperó avance guardado (respuestas o fotos) */
  progresoRestaurado: boolean;

  envio: EstadoEnvio;
  progreso: number;
  errorEnvio: ErrorEnvio | null;
  /** Algún intento anterior se cortó: no sabemos si llegó al servidor */
  huboCorte: boolean;
  envioDudoso: boolean;
  /** Reintentos automáticos seguidos desde el último envío manual */
  reintentosAutomaticos: number;
}

export const initialState: State = {
  hash: null,
  carga: 'inicial',
  errorEnlace: null,
  inspeccion: null,
  rama: null,
  tomas: [],
  preguntas: [],
  respuestas: null,
  fechaInicio: null,
  desdeCache: false,
  restauracion: 'pendiente',
  progresoRestaurado: false,
  envio: 'borrador',
  progreso: 0,
  errorEnvio: null,
  huboCorte: false,
  envioDudoso: false,
  reintentosAutomaticos: 0,
};

export const reducer = createReducer(
  initialState,
  on(InspeccionActions.cargarEnlace, (_state, { hash }) => ({ ...initialState, hash, carga: 'cargando' as const })),
  on(InspeccionActions.cargarEnlaceSuccess, (state, { datos, desdeCache }) => ({
    ...state,
    carga: 'lista' as const,
    inspeccion: String(datos.inspeccion),
    rama: String(datos.rama),
    tomas: armarTomas(datos.informacion),
    preguntas: datos.preguntas.map(armarPregunta),
    fechaInicio: new Date().toISOString(),
    desdeCache,
  })),
  on(InspeccionActions.cargarEnlaceFailure, (state, { codigo }) => ({ ...state, carga: 'error' as const, errorEnlace: codigo })),
  on(InspeccionActions.restaurarProgreso, (state, { respuestas, imagenes, huboCorte }) => ({
    ...state,
    restauracion: 'lista' as const,
    respuestas: respuestas ?? state.respuestas,
    huboCorte: state.huboCorte || huboCorte,
    progresoRestaurado: !!respuestas || imagenes.length > 0,
  })),

  on(InspeccionActions.guardarRespuestas, (state, { respuestas }) => ({ ...state, respuestas })),

  on(InspeccionActions.enviar, (state) => ({
    ...state,
    envio: 'enviando' as const,
    progreso: 0,
    errorEnvio: null,
    reintentosAutomaticos: 0,
  })),
  on(InspeccionActions.reintentoAutomatico, (state) => ({
    ...state,
    envio: 'enviando' as const,
    progreso: 0,
    errorEnvio: null,
    reintentosAutomaticos: state.reintentosAutomaticos + 1,
  })),
  on(InspeccionActions.enviarProgreso, (state, { porcentaje }) => ({ ...state, progreso: porcentaje })),
  on(InspeccionActions.enviarSuccess, (state, { dudosa }) => ({
    ...state,
    envio: 'enviada' as const,
    progreso: 100,
    envioDudoso: dudosa,
  })),
  on(InspeccionActions.enviarFailure, (state, { error }) => ({
    ...state,
    envio: 'error' as const,
    errorEnvio: error,
    huboCorte: state.huboCorte || error.codigo === 'SIN_CONEXION',
  })),
);
