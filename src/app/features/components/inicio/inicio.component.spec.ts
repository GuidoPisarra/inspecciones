import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { InicioComponent } from './inicio.component';
import { InspeccionActions } from '../../../core/store/inspeccion/inspeccion.actions';
import { DetectorVehiculoService } from '../../../core/services/detector-vehiculo.service';
import { initialState } from '../../../core/store/inspeccion/inspeccion.reducer';
import { estadoRaiz, imagenDePrueba, inspeccionLista } from '../../../testing/estado';
import { borrarEnlaceGuardado } from '../../../core/utils/sesion-enlace';

describe('InicioComponent', () => {
  let fixture: ComponentFixture<InicioComponent>;
  let store: MockStore;
  let router: jasmine.SpyObj<Router>;
  let detector: jasmine.SpyObj<DetectorVehiculoService>;

  function crear(queryParams: Record<string, string>, estado = estadoRaiz()): void {
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    detector = jasmine.createSpyObj<DetectorVehiculoService>('DetectorVehiculoService', ['cargar']);
    detector.cargar.and.returnValue(new Promise(() => { /* sigue descargando */ }));
    TestBed.configureTestingModule({
      declarations: [InicioComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        provideMockStore({ initialState: estado }),
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(queryParams) } } },
        { provide: DetectorVehiculoService, useValue: detector },
      ],
    });
    store = TestBed.inject(MockStore);
    spyOn(store, 'dispatch');
    fixture = TestBed.createComponent(InicioComponent);
    fixture.detectChanges();
  }

  beforeEach(() => borrarEnlaceGuardado());
  afterEach(() => borrarEnlaceGuardado());

  it('con ?id= valida el link y lo saca de la barra de direcciones', () => {
    crear({ id: 'abc+def=' });

    expect(store.dispatch).toHaveBeenCalledWith(InspeccionActions.cargarEnlace({ hash: 'abc+def=' }));
    expect(router.navigate).toHaveBeenCalledWith([], jasmine.objectContaining({ queryParams: {}, replaceUrl: true }));
  });

  it('un "+" convertido en espacio por la URL se restaura', () => {
    crear({ id: 'abc def=' });

    expect(store.dispatch).toHaveBeenCalledWith(InspeccionActions.cargarEnlace({ hash: 'abc+def=' }));
  });

  it('sin link muestra que no es válido', () => {
    crear({});

    expect(store.dispatch).toHaveBeenCalledWith(InspeccionActions.cargarEnlaceFailure({ codigo: 'LINK_INVALIDO' }));
  });

  it('si el link ya está cargado no lo vuelve a pedir', () => {
    crear({ id: 'abc' }, estadoRaiz(inspeccionLista({ hash: 'abc' })));

    expect(store.dispatch).not.toHaveBeenCalled();
  });

  it('muestra el mensaje del link usado', () => {
    crear({ id: 'abc' }, estadoRaiz({ ...initialState, hash: 'otro', carga: 'error', errorEnlace: 'LINK_USADO' }));

    expect(fixture.nativeElement.textContent).toContain('Esta inspección ya fue enviada');
    expect(fixture.nativeElement.querySelector('.error-enlace button')).toBeNull();
  });

  it('empieza a descargar el detector apenas se abre el link, sin esperar al backend', () => {
    crear({ id: 'abc' });

    expect(detector.cargar).toHaveBeenCalled();
  });

  it('sin link no descarga el detector', () => {
    crear({});

    expect(detector.cargar).not.toHaveBeenCalled();
  });

  it('una inspección empezada ofrece continuar en el paso que quedó', () => {
    const estado = inspeccionLista({ hash: 'abc', respuestas: { '027': '1', '006': 'NO', CartaDanio: 'x' }, progresoRestaurado: true });
    crear({ id: 'abc' }, estadoRaiz(estado, [imagenDePrueba('captureButtonFrente')]));
    const elemento: HTMLElement = fixture.nativeElement;

    expect(elemento.textContent).toContain('tenés 1 de 5 fotos');
    elemento.querySelector<HTMLButtonElement>('.comenzar')!.click();

    expect(router.navigate).toHaveBeenCalledWith(['/camera-capture']);
  });

  it('con todas las fotos, continuar lleva a la revisión', () => {
    const estado = inspeccionLista({ hash: 'abc', respuestas: { '027': '1', '006': 'NO', CartaDanio: 'x' }, progresoRestaurado: true });
    const fotos = estado.tomas.map((toma) => imagenDePrueba(toma.id));
    crear({ id: 'abc' }, estadoRaiz(estado, fotos));

    fixture.nativeElement.querySelector('.comenzar').click();

    expect(router.navigate).toHaveBeenCalledWith(['/finish']);
  });

  it('avisa cuando se usó la copia guardada por falta de conexión', () => {
    crear({ id: 'abc' }, estadoRaiz(inspeccionLista({ hash: 'abc', desdeCache: true })));

    expect(fixture.nativeElement.textContent).toContain('No pudimos conectarnos');
  });
});
