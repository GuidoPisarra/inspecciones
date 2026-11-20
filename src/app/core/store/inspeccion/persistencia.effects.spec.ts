import { TestBed } from '@angular/core/testing';
import { provideMockActions } from '@ngrx/effects/testing';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { Action } from '@ngrx/store';
import { firstValueFrom, Observable, ReplaySubject, toArray } from 'rxjs';
import { PersistenciaEffects } from './persistencia.effects';
import { InspeccionActions } from './inspeccion.actions';
import { State } from './inspeccion.reducer';
import { PersistenciaService, ProgresoGuardado } from '../../services/persistencia.service';
import { ImagenVehiculoActions } from '../../../features/components/camera-capture/store/actions/imagen-vehiculo.actions';
import { DATOS_ENLACE } from '../../../testing/datos-enlace.fixture';
import { imagenDePrueba, inspeccionLista } from '../../../testing/estado';

describe('PersistenciaEffects', () => {
  let acciones$: ReplaySubject<Action>;
  let store: MockStore;
  let persistencia: jasmine.SpyObj<PersistenciaService>;
  let effects: PersistenciaEffects;

  function configurar(inspeccion: State): void {
    store.setState({ inspeccion, imagenVehiculo: { imagenes: [], subidas: {} } });
  }

  function ejecutar(efecto: Observable<unknown>, ...acciones: Action[]): Promise<unknown[]> {
    acciones.forEach((accion) => acciones$.next(accion));
    acciones$.complete();
    return firstValueFrom(efecto.pipe(toArray()));
  }

  beforeEach(() => {
    acciones$ = new ReplaySubject<Action>();
    persistencia = jasmine.createSpyObj<PersistenciaService>('PersistenciaService', [
      'leer', 'guardarInspeccion', 'guardarFoto', 'borrarFoto', 'borrarFotos', 'borrar', 'purgarViejas',
    ]);
    persistencia.leer.and.resolveTo(null);
    TestBed.configureTestingModule({
      providers: [
        PersistenciaEffects,
        provideMockActions(() => acciones$),
        provideMockStore(),
        { provide: PersistenciaService, useValue: persistencia },
      ],
    });
    store = TestBed.inject(MockStore);
    effects = TestBed.inject(PersistenciaEffects);
    configurar(inspeccionLista({ hash: 'abc' }));
  });

  it('al abrir el link restaura lo guardado y guarda la copia de los datos', async () => {
    const guardado: ProgresoGuardado = {
      inspeccion: {
        hash: 'abc', esquema: 1, actualizado: '', datos: null,
        respuestas: { '027': '45000' }, huboCorte: false, envioEnCurso: true,
      },
      imagenes: [imagenDePrueba('captureButtonFrente')],
    };
    persistencia.leer.and.resolveTo(guardado);

    const [accion] = await ejecutar(effects.restaurar$, InspeccionActions.cargarEnlaceSuccess({ datos: DATOS_ENLACE, desdeCache: false }));
    const restaurado = accion as ReturnType<typeof InspeccionActions.restaurarProgreso>;

    expect(persistencia.guardarInspeccion).toHaveBeenCalledWith('abc', { datos: DATOS_ENLACE });
    expect(restaurado.type).toBe(InspeccionActions.restaurarProgreso.type);
    expect(restaurado.respuestas).toEqual({ '027': '45000' });
    expect(restaurado.imagenes[0].toma).toBe('captureButtonFrente');
    expect(restaurado.imagenes[0].url).toMatch(/^blob:/);
    // Se cerró la página durante un envío: no sabemos si llegó
    expect(restaurado.huboCorte).toBeTrue();
  });

  it('si no había nada guardado restaura vacío', async () => {
    const [accion] = await ejecutar(effects.restaurar$, InspeccionActions.cargarEnlaceSuccess({ datos: DATOS_ENLACE, desdeCache: true }));

    expect(accion).toEqual(InspeccionActions.restaurarProgreso({ respuestas: null, imagenes: [], huboCorte: false }));
    // Con datos de la copia no se vuelve a guardar la copia
    expect(persistencia.guardarInspeccion).not.toHaveBeenCalled();
  });

  it('guarda respuestas y fotos, en orden', async () => {
    const foto = imagenDePrueba('captureButtonFrente', 'f1');
    await ejecutar(
      effects.guardar$,
      InspeccionActions.guardarRespuestas({ respuestas: { '027': '1' } }),
      ImagenVehiculoActions.agregarImagen({ imagen: foto }),
      ImagenVehiculoActions.eliminarImagen({ id: 'f1' }),
      ImagenVehiculoActions.limpiarImagenes(),
    );

    expect(persistencia.guardarInspeccion).toHaveBeenCalledWith('abc', { respuestas: { '027': '1' } });
    expect(persistencia.guardarFoto).toHaveBeenCalledWith('abc', foto);
    expect(persistencia.borrarFoto).toHaveBeenCalledWith('f1');
    expect(persistencia.borrarFotos).toHaveBeenCalledWith('abc');
  });

  it('marca el envío en curso y lo limpia al fallar', async () => {
    configurar(inspeccionLista({ hash: 'abc', huboCorte: true }));

    await ejecutar(
      effects.guardar$,
      InspeccionActions.enviar(),
      InspeccionActions.enviarFailure({ error: { codigo: 'SIN_CONEXION', idError: null } }),
    );

    expect(persistencia.guardarInspeccion.calls.allArgs()).toEqual([
      ['abc', { envioEnCurso: true }],
      ['abc', { envioEnCurso: false, huboCorte: true }],
    ]);
  });

  it('enviada: borra todo lo guardado', async () => {
    await ejecutar(effects.guardar$, InspeccionActions.enviarSuccess({ dudosa: false }));

    expect(persistencia.borrar).toHaveBeenCalledWith('abc');
  });

  it('link usado o vencido: borra lo guardado; sin conexión: lo conserva', async () => {
    await ejecutar(
      effects.guardar$,
      InspeccionActions.cargarEnlaceFailure({ codigo: 'SIN_CONEXION' }),
      InspeccionActions.cargarEnlaceFailure({ codigo: 'LINK_USADO' }),
    );

    expect(persistencia.borrar).toHaveBeenCalledTimes(1);
    expect(persistencia.borrar).toHaveBeenCalledWith('abc');
  });
});
