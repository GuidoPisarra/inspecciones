import { armarTomas, tomasVisibles } from './tomas';
import { EtapaBackend } from '../../../../core/models/inspeccion';
import { ETAPAS_RAMA_4 } from '../../../../testing/datos-enlace.fixture';

describe('tomas', () => {
  it('arma solo las etapas con foto, en orden de posición', () => {
    const desordenadas = [...ETAPAS_RAMA_4].reverse();
    const tomas = armarTomas(desordenadas);

    expect(tomas.map((t) => t.id)).toEqual([
      'captureButtonLateralIzquierdo',
      'captureButtonLateralDerecho',
      'captureButtonTrasera',
      'captureButtonFrente',
      'captureButtonParabrisasDentro',
    ]);
  });

  it('usa la guía local y la configuración conocida de cada toma', () => {
    const [lateralIzquierdo, , , frente, parabrisas] = armarTomas(ETAPAS_RAMA_4);

    expect(lateralIzquierdo.titulo).toBe('Lateral Izquierdo');
    expect(lateralIzquierdo.guia).toBe('assets/images/etapas/delantera-izq.png');
    expect(lateralIzquierdo.requiereVehiculo).toBeTrue();
    expect(frente.tituloCorto).toBe('Frente');
    expect(parabrisas.requiereVehiculo).toBeFalse();
  });

  it('una etapa desconocida usa su título y descripción, sin validar vehículo ni guía', () => {
    const nueva: EtapaBackend = {
      rama: '4', titulo: 'Baúl abierto', descripcion: 'Foto del baúl.', html: null,
      imagen: '/images/no-existe.png', capturaFoto: 1, boton: null, posicion: 8, claseCss: null,
    };

    const [toma] = armarTomas([nueva]);

    expect(toma.id).toBe('baul-abierto');
    expect(toma.tituloCorto).toBe('Baúl abierto');
    expect(toma.instruccion).toBe('Foto del baúl.');
    expect(toma.guia).toBeNull();
    expect(toma.requiereVehiculo).toBeFalse();
  });

  it('la oblea de VTV solo se pide si la respuesta de VTV es SI', () => {
    const oblea: EtapaBackend = {
      rama: '4', titulo: 'Oblea VTV', descripcion: 'Foto de la oblea VTV.', html: null,
      imagen: '/images/tarjeta.png', capturaFoto: '1', boton: 'captureButtonOblea', posicion: 10, claseCss: null,
    };
    const tomas = armarTomas([...ETAPAS_RAMA_4, oblea]);

    expect(tomasVisibles(tomas, { '006': 'NO' }).some((t) => t.id === 'captureButtonOblea')).toBeFalse();
    expect(tomasVisibles(tomas, null).some((t) => t.id === 'captureButtonOblea')).toBeFalse();
    expect(tomasVisibles(tomas, { '006': 'SI' }).some((t) => t.id === 'captureButtonOblea')).toBeTrue();
  });
});
