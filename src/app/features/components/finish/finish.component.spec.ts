import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { FinishComponent } from './finish.component';
import { ConfirmacionService } from '../../../core/services/confirmacion.service';
import { InspeccionActions } from '../../../core/store/inspeccion/inspeccion.actions';
import { State } from '../../../core/store/inspeccion/inspeccion.reducer';
import { estadoRaiz, inspeccionLista } from '../../../testing/estado';
import { guardarEnlace, leerEnlaceGuardado } from '../../../core/utils/sesion-enlace';

const RESPUESTAS = { '027': '45000', '006': 'NO', CartaDanio: 'Sin daños' };

describe('FinishComponent', () => {
  let fixture: ComponentFixture<FinishComponent>;
  let store: MockStore;
  let confirmacion: jasmine.SpyObj<ConfirmacionService>;

  function crear(cambios: Partial<State>): HTMLElement {
    confirmacion = jasmine.createSpyObj<ConfirmacionService>('ConfirmacionService', ['confirmar']);
    TestBed.configureTestingModule({
      declarations: [FinishComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        provideMockStore({ initialState: estadoRaiz(inspeccionLista({ respuestas: RESPUESTAS, ...cambios })) }),
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigate']) },
        { provide: ConfirmacionService, useValue: confirmacion },
      ],
    });
    store = TestBed.inject(MockStore);
    spyOn(store, 'dispatch');
    fixture = TestBed.createComponent(FinishComponent);
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  it('muestra las respuestas con su etiqueta', () => {
    const elemento = crear({});

    expect(elemento.textContent).toContain('Kilometraje');
    expect(elemento.textContent).toContain('45000');
    expect(elemento.textContent).toContain('Sin daños');
  });

  it('envía después de confirmar', async () => {
    const elemento = crear({});
    confirmacion.confirmar.and.resolveTo(true);

    elemento.querySelector<HTMLButtonElement>('.envio .btn-primario')!.click();
    await fixture.whenStable();

    expect(store.dispatch).toHaveBeenCalledWith(InspeccionActions.enviar());
  });

  it('link vencido al enviar: avisa y no ofrece reintentar', () => {
    const elemento = crear({ envio: 'error', errorEnvio: { codigo: 'LINK_VENCIDO', idError: 'abc' } });

    expect(elemento.textContent).toContain('El link venció');
    expect(elemento.textContent).toContain('abc');
    expect(elemento.querySelector('.envio .btn-primario')).toBeNull();
  });

  it('sin conexión: ofrece reintentar', () => {
    const elemento = crear({ envio: 'error', errorEnvio: { codigo: 'SIN_CONEXION', idError: null } });

    expect(elemento.querySelector('.envio .btn-primario')?.textContent).toContain('Reintentar');
  });

  it('enviada: confirma y olvida el link guardado', () => {
    guardarEnlace('abc');
    const elemento = crear({ envio: 'enviada' });

    expect(elemento.textContent).toContain('recibimos tu inspección');
    expect(elemento.textContent).toContain('1234567');
    expect(leerEnlaceGuardado()).toBeNull();
  });
});
