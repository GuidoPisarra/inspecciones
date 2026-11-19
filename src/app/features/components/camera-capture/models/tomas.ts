export type TomaId = 'frente' | 'lateral-izquierdo' | 'trasera' | 'lateral-derecho' | 'tablero';

export interface Toma {
  id: TomaId;
  titulo: string;
  tituloCorto: string;
  instruccion: string;
  /** Imagen guía que se superpone a la cámara */
  guia: string | null;
  /** Mostrar la guía espejada horizontalmente */
  espejar?: boolean;
  /** La foto debe contener un vehículo (se valida con el detector) */
  requiereVehiculo: boolean;
  /** Intentar leer la patente de esta foto */
  leerPatente: boolean;
}

export const TOMAS: Toma[] = [
  {
    id: 'frente',
    titulo: 'Frente',
    tituloCorto: 'Frente',
    instruccion: 'Parate frente al auto, a unos 3 metros. Que se vean la patente y las dos ópticas.',
    guia: 'assets/images/auto-frente.png',
    requiereVehiculo: true,
    leerPatente: true,
  },
  {
    id: 'lateral-izquierdo',
    titulo: 'Lateral izquierdo',
    tituloCorto: 'Izq.',
    instruccion: 'Parate del lado del conductor y encuadrá el auto completo, de punta a punta.',
    guia: 'assets/images/auto-lateral.svg',
    requiereVehiculo: true,
    leerPatente: false,
  },
  {
    id: 'trasera',
    titulo: 'Trasera',
    tituloCorto: 'Trasera',
    instruccion: 'Parate detrás del auto, a unos 3 metros. Que se vea la patente completa.',
    guia: 'assets/images/auto-detras.png',
    requiereVehiculo: true,
    leerPatente: true,
  },
  {
    id: 'lateral-derecho',
    titulo: 'Lateral derecho',
    tituloCorto: 'Der.',
    instruccion: 'Parate del lado del acompañante y encuadrá el auto completo, de punta a punta.',
    guia: 'assets/images/auto-lateral.svg',
    espejar: true,
    requiereVehiculo: true,
    leerPatente: false,
  },
  {
    id: 'tablero',
    titulo: 'Tablero',
    tituloCorto: 'Tablero',
    instruccion: 'Con el auto encendido, sacá una foto del tablero donde se lea el kilometraje.',
    guia: 'assets/images/tablero.svg',
    requiereVehiculo: false,
    leerPatente: false,
  },
];
