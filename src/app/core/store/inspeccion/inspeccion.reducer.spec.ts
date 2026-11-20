import { initialState, reducer } from './inspeccion.reducer';
import { InspeccionActions } from './inspeccion.actions';
import { DATOS_ENLACE } from '../../../testing/datos-enlace.fixture';

describe('inspeccion reducer', () => {
  it('cargarEnlace empieza de cero con el hash nuevo', () => {
    const previo = { ...initialState, hash: 'viejo', respuestas: { '027': '1' }, envio: 'error' as const };

    const estado = reducer(previo, InspeccionActions.cargarEnlace({ hash: 'nuevo' }));

    expect(estado.hash).toBe('nuevo');
    expect(estado.carga).toBe('cargando');
    expect(estado.respuestas).toBeNull();
    expect(estado.envio).toBe('borrador');
  });

  it('cargarEnlaceSuccess arma tomas y preguntas', () => {
    const estado = reducer(initialState, InspeccionActions.cargarEnlaceSuccess({ datos: DATOS_ENLACE, desdeCache: false }));

    expect(estado.carga).toBe('lista');
    expect(estado.inspeccion).toBe('1234567');
    expect(estado.rama).toBe('4');
    expect(estado.tomas.length).toBe(5);
    expect(estado.preguntas.map((p) => p.id)).toEqual(['027', '006', 'CartaDanio']);
  });

  it('cargarEnlaceFailure guarda el código', () => {
    const estado = reducer(initialState, InspeccionActions.cargarEnlaceFailure({ codigo: 'LINK_VENCIDO' }));

    expect(estado.carga).toBe('error');
    expect(estado.errorEnlace).toBe('LINK_VENCIDO');
  });

  it('un corte de conexión queda registrado para los reintentos', () => {
    let estado = reducer(initialState, InspeccionActions.enviar());
    estado = reducer(estado, InspeccionActions.enviarFailure({ error: { codigo: 'SIN_CONEXION', idError: null } }));
    estado = reducer(estado, InspeccionActions.enviar());
    estado = reducer(estado, InspeccionActions.enviarFailure({ error: { codigo: 'ERROR', idError: 'x' } }));

    expect(estado.envio).toBe('error');
    expect(estado.huboCorte).toBeTrue();
    expect(estado.errorEnvio?.codigo).toBe('ERROR');
  });

  it('enviarProgreso y enviarSuccess', () => {
    let estado = reducer(initialState, InspeccionActions.enviar());
    estado = reducer(estado, InspeccionActions.enviarProgreso({ porcentaje: 40 }));
    expect(estado.progreso).toBe(40);

    estado = reducer(estado, InspeccionActions.enviarSuccess({ dudosa: true }));
    expect(estado.envio).toBe('enviada');
    expect(estado.envioDudoso).toBeTrue();
  });

  it('restaurarProgreso recupera respuestas y un corte anterior', () => {
    const cargada = reducer(initialState, InspeccionActions.cargarEnlaceSuccess({ datos: DATOS_ENLACE, desdeCache: true }));
    expect(cargada.restauracion).toBe('pendiente');
    expect(cargada.desdeCache).toBeTrue();

    const estado = reducer(cargada, InspeccionActions.restaurarProgreso({ respuestas: { '027': '1' }, imagenes: [], huboCorte: true }));

    expect(estado.restauracion).toBe('lista');
    expect(estado.respuestas).toEqual({ '027': '1' });
    expect(estado.huboCorte).toBeTrue();
    expect(estado.progresoRestaurado).toBeTrue();
  });

  it('restaurarProgreso sin nada guardado no es una inspección retomada', () => {
    const estado = reducer(initialState, InspeccionActions.restaurarProgreso({ respuestas: null, imagenes: [], huboCorte: false }));

    expect(estado.progresoRestaurado).toBeFalse();
    expect(estado.restauracion).toBe('lista');
  });

  it('los reintentos automáticos se cuentan y un envío manual reinicia la cuenta', () => {
    let estado = reducer(initialState, InspeccionActions.reintentoAutomatico());
    estado = reducer(estado, InspeccionActions.reintentoAutomatico());
    expect(estado.reintentosAutomaticos).toBe(2);
    expect(estado.envio).toBe('enviando');

    estado = reducer(estado, InspeccionActions.enviar());
    expect(estado.reintentosAutomaticos).toBe(0);
  });
});
