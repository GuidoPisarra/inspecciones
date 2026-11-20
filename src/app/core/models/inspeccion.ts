/** Etapa (pantalla) tal como la devuelve /solicitar_datos (tabla LPS_Inspecciones_datos). */
export interface EtapaBackend {
  rama: string;
  titulo: string;
  descripcion: string | null;
  html: string | null;
  imagen: string | null;
  /** "1" si la etapa pide una foto */
  capturaFoto: string | number | null;
  boton: string | null;
  posicion: string | number | null;
  claseCss: string | null;
}

/** respuesta: [] es texto libre; un objeto { clave: etiqueta } es una lista de opciones. */
export interface PreguntaBackend {
  idPregunta: string;
  descripcion: string;
  respuesta: unknown[] | Record<string, string>;
}

export interface DatosEnlace {
  informacion: EtapaBackend[];
  preguntas: PreguntaBackend[];
  inspeccion: string;
  rama: string;
}

/** Códigos con los que /solicitar_datos rechaza un link, más los casos que detecta el frontend. */
export type CodigoEnlace = 'LINK_INVALIDO' | 'LINK_USADO' | 'LINK_VENCIDO' | 'SIN_CONEXION' | 'ERROR';

export type TipoPregunta = 'numero' | 'texto' | 'texto-largo' | 'opciones';

export interface OpcionPregunta {
  valor: string;
  etiqueta: string;
}

export interface Pregunta {
  id: string;
  /** descripción original del backend (se reenvía tal cual al grabar) */
  descripcion: string;
  etiqueta: string;
  ayuda: string | null;
  placeholder: string | null;
  tipo: TipoPregunta;
  opciones: OpcionPregunta[];
  maxLength: number | null;
}

/** Respuesta por id de pregunta */
export type Respuestas = Record<string, string>;

/** Id de la pregunta de VTV: la toma de la oblea solo se pide si la respuesta es "SI". */
export const ID_PREGUNTA_VTV = '006';
export const ID_CARTA_DANIO = 'CartaDanio';
export const MAX_CARTA_DANIO = 250;

type ConfigPregunta = Partial<Pick<Pregunta, 'etiqueta' | 'ayuda' | 'placeholder' | 'tipo' | 'maxLength'>>;

/**
 * Textos y tipo de campo para las preguntas conocidas. El backend solo manda una descripción
 * técnica (ej. "OBLEA TECNICA-POSEE VTV"); las preguntas nuevas usan esa descripción.
 */
export const CONFIG_PREGUNTAS: Record<string, ConfigPregunta> = {
  '027': {
    etiqueta: 'Kilometraje',
    ayuda: 'Lo ves en el tablero del vehículo.',
    placeholder: 'Ej: 45000',
    tipo: 'numero',
  },
  [ID_PREGUNTA_VTV]: {
    etiqueta: '¿El vehículo tiene la VTV vigente?',
  },
  [ID_CARTA_DANIO]: {
    etiqueta: 'Daños del vehículo',
    ayuda: 'Contanos si tiene rayones, golpes u otros daños. Si no tiene, escribí "Sin daños".',
    placeholder: 'Ej: Rayón en la puerta del acompañante',
    tipo: 'texto-largo',
    maxLength: MAX_CARTA_DANIO,
  },
};

function capitalizar(texto: string): string {
  const minusculas = texto.trim().toLowerCase();
  return minusculas.charAt(0).toUpperCase() + minusculas.slice(1);
}

export function armarPregunta(pregunta: PreguntaBackend): Pregunta {
  const config = CONFIG_PREGUNTAS[pregunta.idPregunta] ?? {};
  const opciones = Array.isArray(pregunta.respuesta)
    ? []
    : Object.values(pregunta.respuesta ?? {}).map((etiqueta) => ({ valor: String(etiqueta), etiqueta: String(etiqueta) }));
  return {
    id: pregunta.idPregunta,
    descripcion: pregunta.descripcion,
    etiqueta: config.etiqueta ?? capitalizar(pregunta.descripcion),
    ayuda: config.ayuda ?? null,
    placeholder: config.placeholder ?? null,
    tipo: opciones.length > 0 ? 'opciones' : config.tipo ?? 'texto',
    opciones,
    maxLength: config.maxLength ?? null,
  };
}
