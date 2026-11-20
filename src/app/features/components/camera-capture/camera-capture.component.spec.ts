import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { provideMockStore } from '@ngrx/store/testing';
import { CameraCaptureComponent } from './camera-capture.component';
import { DetectorVehiculoService } from '../../../core/services/detector-vehiculo.service';
import { ConfirmacionService } from '../../../core/services/confirmacion.service';
import { estadoRaiz, inspeccionLista } from '../../../testing/estado';

describe('CameraCaptureComponent', () => {
  let fixture: ComponentFixture<CameraCaptureComponent>;

  function crear(queryParams: Record<string, string> = {}): HTMLElement {
    TestBed.configureTestingModule({
      declarations: [CameraCaptureComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        provideMockStore({ initialState: estadoRaiz(inspeccionLista({ respuestas: { '006': 'NO' } })) }),
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigate']) },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(queryParams) } } },
        { provide: DetectorVehiculoService, useValue: { cargar: () => new Promise(() => { /* nunca termina */ }) } },
        { provide: ConfirmacionService, useValue: jasmine.createSpyObj('ConfirmacionService', ['confirmar']) },
      ],
    });
    fixture = TestBed.createComponent(CameraCaptureComponent);
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  afterEach(() => fixture?.destroy());

  it('explica qué fotos se van a sacar, según las etapas del backend', () => {
    const elemento = crear();

    expect(elemento.textContent).toContain('Vamos a sacar 5 fotos');
    expect(elemento.textContent).toContain('parabrisas interior');
  });

  it('se puede entrar directo a una toma para repetirla', () => {
    crear({ toma: 'captureButtonFrente' });

    expect((fixture.componentInstance as unknown as { tomaActual: { id: string } }).tomaActual.id).toBe('captureButtonFrente');
  });
});
