import { TestBed } from '@angular/core/testing';
import { provideMockActions } from '@ngrx/effects/testing';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { Action } from '@ngrx/store';
import { firstValueFrom, Observable, of, ReplaySubject, Subject, throwError, toArray } from 'rxjs';
import { ConexionService } from '../../services/conexion.service';
import { PersistenciaService, ProgresoGuardado } from '../../services/persistencia.service';
import { ESPERA_REINTENTO_MS } from '../../utils/reintentos';
import { InspeccionEffects } from './inspeccion.effects';
import { InspeccionActions } from './inspeccion.actions';
import { initialState, reducer, State } from './inspeccion.reducer';
import { inspeccionFeatureName } from './inspeccion.reducer';
import { imagenVehiculoFeatureName } from '../../../features/components/camera-capture/store/reducers/imagen-vehiculo.reducer';
import { EventoEnvio, InspeccionApiService } from '../../services/inspeccion-api.service';
import { DATOS_ENLACE } from '../../../testing/datos-enlace.fixture';
import { EstadoSubida, ImagenVehiculo } from '../../../features/components/camera-capture/models/ImagenVehiculo';
import { ImagenVehiculoActions } from '../../../features/components/camera-capture/store/actions/imagen-vehiculo.actions';
import { MODO_ENVIO, ModoEnvio } from '../../utils/modo-envio';

function imagen(toma: string): ImagenVehiculo {
  return {
    id: `img-${toma}`, toma, archivo: new File([], 'x.jpg'), url: 'blob:x', deteccion: null,
    calidad: { brillo: 0, nitidez: 0, oscura: false, borrosa: false },
    fecha: '', ubicacion: null, ancho: 0, alto: 0,
  };
}

const ESTADO_LISTO: State = {
  ...reducer(initialState, InspeccionActions.cargarEnlaceSuccess({ datos: DATOS_ENLACE, desdeCache: false })),
  hash: 'abc',
  respuestas: { '027': '45000', '006': 'NO', CartaDanio: 'Sin daños' },
};

const TODAS_LAS_FOTOS = ESTADO_LISTO.tomas.map((t) => imagen(t.id));

describe('InspeccionEffects', () => {
  let acciones$: ReplaySubject<Action>;
  let api: jasmine.SpyObj<InspeccionApiService>;
  let store: MockStore;
  let effects: InspeccionEffects;
  let persistencia: jasmine.SpyObj<PersistenciaService>;
  let volvio$: Subject<void>;

  function configurar(inspeccion: State, imagenes: ImagenVehiculo[], subidas: Record<string, EstadoSubida> = {}): void {
    store.setState({ [inspeccionFeatureName]: inspeccion, [imagenVehiculoFeatureName]: { imagenes, subidas } });
  }

  function ejecutar(efecto: Observable<Action>, accion: Action): Promise<Action[]> {
    acciones$.next(accion);
    acciones$.complete();
    return firstValueFrom(efecto.pipe(toArray()));
  }

  function iniciar(modo: ModoEnvio): void {
    TestBed.resetTestingModule();
    acciones$ = new ReplaySubject<Action>(1);
    api = jasmine.createSpyObj<InspeccionApiService>('InspeccionApiService', ['solicitarDatos', 'grabarInspeccion', 'subirFoto', 'confirmar']);
    persistencia = jasmine.createSpyObj<PersistenciaService>('PersistenciaService', ['leer']);
    persistencia.leer.and.resolveTo(null);
    volvio$ = new Subject<void>();
    TestBed.configureTestingModule({
      providers: [
        InspeccionEffects,
        provideMockActions(() => acciones$),
        provideMockStore(),
        { provide: InspeccionApiService, useValue: api },
        { provide: PersistenciaService, useValue: persistencia },
        { provide: ConexionService, useValue: { volvio$ } },
        { provide: ESPERA_REINTENTO_MS, useValue: 0 },
        { provide: MODO_ENVIO, useValue: modo },
      ],
    });
    store = TestBed.inject(MockStore);
    effects = TestBed.inject(InspeccionEffects);
  }

  // Salvo el bloque "modo por-foto", las pruebas de envío usan el endpoint completo (/api/grabar_inspeccion)
  beforeEach(() => iniciar('completo'));

  describe('modo por-foto', () => {
    beforeEach(() => iniciar('por-foto'));

    it('sube solo las fotos que faltan, en orden, y confirma', async () => {
      const subidas: Record<string, EstadoSubida> = { [TODAS_LAS_FOTOS[0].id]: 'subida', [TODAS_LAS_FOTOS[1].id]: 'error' };
      configurar(ESTADO_LISTO, TODAS_LAS_FOTOS, subidas);
      api.subirFoto.and.returnValue(of(undefined));
      api.confirmar.and.returnValue(of(undefined));

      const resultado = await ejecutar(effects.enviar$, InspeccionActions.enviar());

      expect(api.subirFoto.calls.allArgs().map(([hash, foto]) => [hash, foto.id])).toEqual(
        TODAS_LAS_FOTOS.slice(1).map((foto) => ['abc', foto.id])
      );
      expect(api.confirmar).toHaveBeenCalledWith('abc', ESTADO_LISTO.preguntas, ESTADO_LISTO.respuestas!);
      expect(api.grabarInspeccion).not.toHaveBeenCalled();
      expect(resultado[0]).toEqual(InspeccionActions.enviarProgreso({ porcentaje: 17 }));
      expect(resultado).toContain(ImagenVehiculoActions.subirImagenSuccess({ id: TODAS_LAS_FOTOS[1].id }));
      expect(resultado[resultado.length - 1]).toEqual(InspeccionActions.enviarSuccess({ dudosa: false }));
    });

    it('si se corta una subida no confirma y queda para reintentar', async () => {
      configurar(ESTADO_LISTO, TODAS_LAS_FOTOS);
      api.subirFoto.and.returnValues(of(undefined), throwError(() => ({ codigo: 'SIN_CONEXION', idError: null })));

      const resultado = await ejecutar(effects.enviar$, InspeccionActions.enviar());

      expect(api.subirFoto).toHaveBeenCalledTimes(2);
      expect(api.confirmar).not.toHaveBeenCalled();
      expect(resultado[resultado.length - 1]).toEqual(InspeccionActions.enviarFailure({ error: { codigo: 'SIN_CONEXION', idError: null } }));
    });

    it('un link vencido al confirmar se informa', async () => {
      const todasSubidas = Object.fromEntries(TODAS_LAS_FOTOS.map((foto) => [foto.id, 'subida' as EstadoSubida]));
      configurar(ESTADO_LISTO, TODAS_LAS_FOTOS, todasSubidas);
      api.confirmar.and.returnValue(throwError(() => ({ codigo: 'LINK_VENCIDO', idError: 'x' })));

      const resultado = await ejecutar(effects.enviar$, InspeccionActions.enviar());

      expect(api.subirFoto).not.toHaveBeenCalled();
      expect(resultado[resultado.length - 1]).toEqual(InspeccionActions.enviarFailure({ error: { codigo: 'LINK_VENCIDO', idError: 'x' } }));
    });
  });

  it('cargarEnlace: éxito', async () => {
    api.solicitarDatos.and.returnValue(of(DATOS_ENLACE));

    const resultado = await ejecutar(effects.cargarEnlace$, InspeccionActions.cargarEnlace({ hash: 'abc' }));

    expect(api.solicitarDatos).toHaveBeenCalledWith('abc');
    expect(resultado).toEqual([InspeccionActions.cargarEnlaceSuccess({ datos: DATOS_ENLACE, desdeCache: false })]);
  });

  it('cargarEnlace: link usado', async () => {
    api.solicitarDatos.and.returnValue(throwError(() => 'LINK_USADO'));

    const resultado = await ejecutar(effects.cargarEnlace$, InspeccionActions.cargarEnlace({ hash: 'abc' }));

    expect(resultado).toEqual([InspeccionActions.cargarEnlaceFailure({ codigo: 'LINK_USADO' })]);
  });

  it('enviar: manda las fotos de las tomas visibles, en orden, con progreso', async () => {
    configurar(ESTADO_LISTO, [...TODAS_LAS_FOTOS].reverse());
    const eventos: EventoEnvio[] = [{ tipo: 'progreso', porcentaje: 50 }, { tipo: 'enviada' }];
    api.grabarInspeccion.and.returnValue(of(...eventos));

    const resultado = await ejecutar(effects.enviar$, InspeccionActions.enviar());

    const envio = api.grabarInspeccion.calls.mostRecent().args[0];
    expect(envio.inspeccion).toBe('1234567');
    expect(envio.fotos.map((f) => f.toma.id)).toEqual(ESTADO_LISTO.tomas.map((t) => t.id));
    expect(resultado).toEqual([
      InspeccionActions.enviarProgreso({ porcentaje: 50 }),
      InspeccionActions.enviarSuccess({ dudosa: false }),
    ]);
  });

  it('enviar: sin todas las fotos no llama al backend', async () => {
    configurar(ESTADO_LISTO, TODAS_LAS_FOTOS.slice(1));

    const resultado = await ejecutar(effects.enviar$, InspeccionActions.enviar());

    expect(api.grabarInspeccion).not.toHaveBeenCalled();
    expect(resultado).toEqual([InspeccionActions.enviarFailure({ error: { codigo: 'ERROR', idError: null } })]);
  });

  it('enviar: "link no encontrado" después de un corte se toma como enviada (dudosa)', async () => {
    configurar({ ...ESTADO_LISTO, huboCorte: true }, TODAS_LAS_FOTOS);
    api.grabarInspeccion.and.returnValue(throwError(() => ({ codigo: 'LINK_NO_ENCONTRADO', idError: 'x' })));

    const resultado = await ejecutar(effects.enviar$, InspeccionActions.enviar());

    expect(resultado).toEqual([InspeccionActions.enviarSuccess({ dudosa: true })]);
  });

  it('enviar: "link no encontrado" sin corte previo es un error', async () => {
    configurar(ESTADO_LISTO, TODAS_LAS_FOTOS);
    const error = { codigo: 'LINK_NO_ENCONTRADO' as const, idError: 'x' };
    api.grabarInspeccion.and.returnValue(throwError(() => error));

    const resultado = await ejecutar(effects.enviar$, InspeccionActions.enviar());

    expect(resultado).toEqual([InspeccionActions.enviarFailure({ error })]);
  });

  describe('sin conexión', () => {
    const guardado: ProgresoGuardado = {
      inspeccion: {
        hash: 'abc', esquema: 1, actualizado: '', datos: DATOS_ENLACE,
        respuestas: null, huboCorte: false, envioEnCurso: false,
      },
      imagenes: [],
    };

    it('al abrir el link sin señal sigue con la copia guardada', async () => {
      api.solicitarDatos.and.returnValue(throwError(() => 'SIN_CONEXION'));
      persistencia.leer.and.resolveTo(guardado);

      const resultado = await ejecutar(effects.cargarEnlace$, InspeccionActions.cargarEnlace({ hash: 'abc' }));

      expect(persistencia.leer).toHaveBeenCalledWith('abc');
      expect(resultado).toEqual([InspeccionActions.cargarEnlaceSuccess({ datos: DATOS_ENLACE, desdeCache: true })]);
    });

    it('sin copia guardada informa la falta de conexión', async () => {
      api.solicitarDatos.and.returnValue(throwError(() => 'SIN_CONEXION'));

      const resultado = await ejecutar(effects.cargarEnlace$, InspeccionActions.cargarEnlace({ hash: 'abc' }));

      expect(resultado).toEqual([InspeccionActions.cargarEnlaceFailure({ codigo: 'SIN_CONEXION' })]);
    });

    it('un link rechazado no usa la copia guardada', async () => {
      api.solicitarDatos.and.returnValue(throwError(() => 'LINK_VENCIDO'));
      persistencia.leer.and.resolveTo(guardado);

      const resultado = await ejecutar(effects.cargarEnlace$, InspeccionActions.cargarEnlace({ hash: 'abc' }));

      expect(persistencia.leer).not.toHaveBeenCalled();
      expect(resultado).toEqual([InspeccionActions.cargarEnlaceFailure({ codigo: 'LINK_VENCIDO' })]);
    });

    it('un envío cortado se reintenta solo', async () => {
      configurar({ ...ESTADO_LISTO, reintentosAutomaticos: 1 }, TODAS_LAS_FOTOS);

      const resultado = await ejecutar(
        effects.reintentarConEspera$,
        InspeccionActions.enviarFailure({ error: { codigo: 'SIN_CONEXION', idError: null } })
      );

      expect(resultado).toEqual([InspeccionActions.reintentoAutomatico()]);
    });

    it('después del máximo de reintentos espera a que vuelva la conexión', async () => {
      configurar({ ...ESTADO_LISTO, reintentosAutomaticos: 3 }, TODAS_LAS_FOTOS);

      const resultado = await ejecutar(
        effects.reintentarConEspera$,
        InspeccionActions.enviarFailure({ error: { codigo: 'SIN_CONEXION', idError: null } })
      );

      expect(resultado).toEqual([]);
    });

    it('otros errores no se reintentan solos', async () => {
      configurar(ESTADO_LISTO, TODAS_LAS_FOTOS);

      const resultado = await ejecutar(
        effects.reintentarConEspera$,
        InspeccionActions.enviarFailure({ error: { codigo: 'LINK_VENCIDO', idError: null } })
      );

      expect(resultado).toEqual([]);
    });

    it('cuando vuelve la conexión reintenta un envío cortado', () => {
      const emitidas: Action[] = [];
      effects.reintentarAlVolverLaConexion$.subscribe((accion) => emitidas.push(accion));

      configurar({ ...ESTADO_LISTO, envio: 'borrador' }, TODAS_LAS_FOTOS);
      volvio$.next();
      configurar({ ...ESTADO_LISTO, envio: 'error', errorEnvio: { codigo: 'SIN_CONEXION', idError: null } }, TODAS_LAS_FOTOS);
      volvio$.next();

      expect(emitidas).toEqual([InspeccionActions.reintentoAutomatico()]);
    });
  });
});
