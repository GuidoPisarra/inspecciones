import { EtapaBackend, ID_PREGUNTA_VTV, Respuestas } from '../../../../core/models/inspeccion';

export interface Toma {
  /** Identificador estable: el "boton" de la etapa (ej. captureButtonFrente) */
  id: string;
  /** Título de la etapa en el backend; se manda como descripción de la foto */
  titulo: string;
  tituloCorto: string;
  instruccion: string;
  /** Imagen guía que se superpone a la cámara */
  guia: string | null;
  /** La foto debe contener un vehículo (se valida con el detector) */
  requiereVehiculo: boolean;
  /** Solo se pide si el vehículo tiene VTV */
  soloConVtv: boolean;
}

type ConfigToma = Partial<Pick<Toma, 'tituloCorto' | 'instruccion' | 'requiereVehiculo'>>;

/**
 * Lo que el backend no informa de cada etapa, por "boton". Una etapa nueva que no esté acá
 * se muestra con su título y descripción, sin validar vehículo.
 */
export const CONFIG_TOMAS: Record<string, ConfigToma> = {
  captureButtonLateralIzquierdo: {
    tituloCorto: 'Izq.',
    instruccion: 'Parate del lado del conductor y encuadrá el auto dentro de la guía.',
    requiereVehiculo: true,
  },
  captureButtonLateralDerecho: {
    tituloCorto: 'Der.',
    instruccion: 'Parate del lado del acompañante y encuadrá el auto dentro de la guía.',
    requiereVehiculo: true,
  },
  captureButtonTrasera: {
    tituloCorto: 'Trasera',
    instruccion: 'Parate detrás del auto, a unos 3 metros. Que se vea la patente completa.',
    requiereVehiculo: true,
  },
  captureButtonFrente: {
    tituloCorto: 'Frente',
    instruccion: 'Parate frente al auto, a unos 3 metros. Que se vean la patente y las dos ópticas.',
    requiereVehiculo: true,
  },
  captureButtonParabrisasDentro: {
    tituloCorto: 'Parabrisas',
    instruccion: 'Desde adentro del auto, sacá una foto del parabrisas completo.',
  },
  captureButtonRueda: { tituloCorto: 'Rueda' },
  captureButtonRuedaAuxilio: { tituloCorto: 'Auxilio' },
  captureButtonTablero: {
    tituloCorto: 'Tablero',
    instruccion: 'Con el auto encendido, sacá una foto del tablero donde se lea el kilometraje.',
  },
  captureButtonOblea: { tituloCorto: 'VTV' },
};

/** Guías disponibles en assets/images/etapas (mismos nombres que en el backend). */
const GUIAS = [
  'delantera-der.png',
  'delantera-izq.png',
  'dorso.png',
  'frente-auto.png',
  'parabrisa-dentro-vehiculo.png',
  'rueda.png',
  'tablero.png',
  'tarjeta.png',
];

function guiaLocal(imagen: string | null): string | null {
  const archivo = (imagen ?? '').split('/').pop() ?? '';
  return GUIAS.includes(archivo) ? `assets/images/etapas/${archivo}` : null;
}

function slug(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

/** Convierte las etapas del backend que piden foto en tomas, en el orden de "posicion". */
export function armarTomas(etapas: EtapaBackend[]): Toma[] {
  return [...etapas]
    .filter((etapa) => Number(etapa.capturaFoto) === 1)
    .sort((a, b) => Number(a.posicion) - Number(b.posicion))
    .map((etapa) => {
      const id = etapa.boton?.trim() || slug(etapa.titulo);
      const config = CONFIG_TOMAS[id] ?? {};
      const titulo = etapa.titulo.trim();
      return {
        id,
        titulo,
        tituloCorto: config.tituloCorto ?? titulo,
        instruccion: config.instruccion ?? etapa.descripcion?.trim() ?? '',
        guia: guiaLocal(etapa.imagen),
        requiereVehiculo: config.requiereVehiculo ?? false,
        soloConVtv: /vtv/i.test(titulo),
      };
    });
}

/** Tomas que corresponden según las respuestas (la oblea de VTV solo si la tiene). */
export function tomasVisibles(tomas: Toma[], respuestas: Respuestas | null): Toma[] {
  const tieneVtv = respuestas?.[ID_PREGUNTA_VTV] === 'SI';
  return tomas.filter((toma) => !toma.soloConVtv || tieneVtv);
}
