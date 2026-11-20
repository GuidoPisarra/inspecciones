import { TestBed } from '@angular/core/testing';
import { provideMockActions } from '@ngrx/effects/testing';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { Action } from '@ngrx/store';
import { firstValueFrom, Observable, of, ReplaySubject, Subject, throwError, toArray } from 'rxjs';
import { SubidaEffects } from './subida.effects';
import { InspeccionActions } from './inspeccion.actions';
import { InspeccionApiService } from '../../services/inspeccion-api.service';
import { ConexionService } from '../../services/conexion.service';
import { MODO_ENVIO, ModoEnvio } from '../../utils/modo-envio';
import { ImagenVehiculoActions } from '../../../features/components/camera-capture/store/actions/imagen-vehiculo.actions';
import { EstadoSubida, ImagenVehiculo } from '../../../features/components/camera-capture/models/ImagenVehiculo';
import { estadoRaiz, imagenDePrueba, inspeccionLista } from '../../../testing/estado';

describe('SubidaEffects', () => {
  let acciones$: ReplaySubject<Action>;
  let api: jasmine.SpyObj<InspeccionApiService>;
  let store: MockStore;
  let effects: SubidaEffects;
  let volvio$: Subject<void>;
  const frente = imagenDePrueba('captureButtonFrente', 'foto-1');
  const trasera = imagenDePrueba('captureButtonTrasera', 'foto-2');

  function iniciar(modo: ModoEnvio, imagenes: ImagenVehiculo[] = [], subidas: Record<string, EstadoSubida> = {}): void {
    acciones$ = new ReplaySubject<Action>();
    api = jasmine.createSpyObj<InspeccionApiService>('InspeccionApiService', ['subirFoto']);
    volvio$ = new Subject<void>();
    TestBed.configureTestingModule({
      providers: [
        SubidaEffects,
        provideMockActions(() => acciones$),
        provideMockStore({ initialState: estadoRaiz(inspeccionLista({ hash: 'abc' }), imagenes, subidas) }),
        { provide: InspeccionApiService, useValue: api },
        { provide: ConexionService, useValue: { volvio$ } },
        { provide: MODO_ENVIO, useValue: modo },
      ],
    });
    store = TestBed.inject(MockStore);
    effects = TestBed.inject(SubidaEffects);
  }

  function ejecutar(efecto: Observable<Action>, ...acciones: Action[]): Promise<Action[]> {
    acciones.forEach((accion) => acciones$.next(accion));
    acciones$.complete();
    return firstValueFrom(efecto.pipe(toArray()));
  }

  it('al aceptar una foto la manda a subir', async () => {
    iniciar('por-foto');

    const resultado = await ejecutar(effects.subirAlAceptar$, ImagenVehiculoActions.agregarImagen({ imagen: frente }));

    expect(resultado).toEqual([ImagenVehiculoActions.subirImagen({ id: 'foto-1' })]);
  });

  it('en modo completo no sube nada antes de enviar', async () => {
    iniciar('completo');

    const resultado = await ejecutar(effects.subirAlAceptar$, ImagenVehiculoActions.agregarImagen({ imagen: frente }));

    expect(resultado).toEqual([]);
  });

  it('sube con el hash del link y avisa el resultado', async () => {
    iniciar('por-foto', [frente, trasera]);
    api.subirFoto.and.callFake((_hash, imagen) =>
      imagen.id === 'foto-1' ? of(undefined) : throwError(() => ({ codigo: 'SIN_CONEXION', idError: null })));

    const resultado = await ejecutar(
      effects.subir$,
      ImagenVehiculoActions.subirImagen({ id: 'foto-1' }),
      ImagenVehiculoActions.subirImagen({ id: 'foto-2' }),
    );

    expect(api.subirFoto).toHaveBeenCalledWith('abc', frente);
    expect(resultado).toEqual([
      ImagenVehiculoActions.subirImagenSuccess({ id: 'foto-1' }),
      ImagenVehiculoActions.subirImagenFailure({ id: 'foto-2', error: { codigo: 'SIN_CONEXION', idError: null } }),
    ]);
  });

  it('no sube dos veces la misma foto a la vez', async () => {
    iniciar('por-foto', [frente]);
    const enCurso = new Subject<void>();
    api.subirFoto.and.returnValue(enCurso);

    acciones$.next(ImagenVehiculoActions.subirImagen({ id: 'foto-1' }));
    acciones$.next(ImagenVehiculoActions.subirImagen({ id: 'foto-1' }));
    const resultado = firstValueFrom(effects.subir$.pipe(toArray()));
    acciones$.complete();
    enCurso.next();
    enCurso.complete();

    expect(await resultado).toEqual([ImagenVehiculoActions.subirImagenSuccess({ id: 'foto-1' })]);
    expect(api.subirFoto).toHaveBeenCalledTimes(1);
  });

  it('al retomar vuelve a subir lo guardado (el backend descarta lo que ya tiene)', async () => {
    iniciar('por-foto');

    const resultado = await ejecutar(
      effects.subirRestauradas$,
      InspeccionActions.restaurarProgreso({ respuestas: null, imagenes: [frente, trasera], huboCorte: false }),
    );

    expect(resultado).toEqual([
      ImagenVehiculoActions.subirImagen({ id: 'foto-1' }),
      ImagenVehiculoActions.subirImagen({ id: 'foto-2' }),
    ]);
  });

  it('cuando vuelve la conexión reintenta las que fallaron', () => {
    iniciar('por-foto', [frente, trasera], { 'foto-1': 'subida', 'foto-2': 'error' });
    const emitidas: Action[] = [];
    effects.reintentarAlVolverLaConexion$.subscribe((accion) => emitidas.push(accion));

    volvio$.next();

    expect(emitidas).toEqual([ImagenVehiculoActions.subirImagen({ id: 'foto-2' })]);
  });
});
