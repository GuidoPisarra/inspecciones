import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { FormularioPreguntasComponent } from './formulario-preguntas.component';
import { InspeccionActions } from '../../../core/store/inspeccion/inspeccion.actions';
import { estadoRaiz, inspeccionLista } from '../../../testing/estado';

describe('FormularioPreguntasComponent', () => {
  let fixture: ComponentFixture<FormularioPreguntasComponent>;
  let store: MockStore;
  let router: jasmine.SpyObj<Router>;

  function crear(estado = estadoRaiz(inspeccionLista())): HTMLElement {
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      declarations: [FormularioPreguntasComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [provideMockStore({ initialState: estado }), { provide: Router, useValue: router }],
    });
    store = TestBed.inject(MockStore);
    spyOn(store, 'dispatch');
    fixture = TestBed.createComponent(FormularioPreguntasComponent);
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  function escribir(elemento: HTMLElement, selector: string, valor: string): void {
    const campo = elemento.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)!;
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
  }

  function opcion(elemento: HTMLElement, valor: string): HTMLInputElement {
    const etiqueta = Array.from(elemento.querySelectorAll('label.opcion')).find((l) => l.textContent?.trim() === valor)!;
    return etiqueta.querySelector('input')!;
  }

  it('arma un campo por cada pregunta del backend', () => {
    const elemento = crear();

    expect(elemento.querySelector('#\\30 27')).not.toBeNull();
    expect(elemento.querySelectorAll('input[type=radio]').length).toBe(2);
    expect(elemento.querySelector('textarea#CartaDanio')).not.toBeNull();
    expect(elemento.textContent).not.toContain('póliza');
    expect(elemento.textContent).not.toContain('Patente');
  });

  it('no avanza si falta completar', () => {
    const elemento = crear();

    elemento.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    fixture.detectChanges();

    expect(store.dispatch).not.toHaveBeenCalled();
    expect(elemento.textContent).toContain('Completá este dato');
    expect(elemento.textContent).toContain('Elegí una opción');
  });

  it('el kilometraje acepta solo números', () => {
    const elemento = crear();
    escribir(elemento, '#\\30 27', '45.000');
    elemento.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    fixture.detectChanges();

    expect(elemento.textContent).toContain('Ingresá solo números');
  });

  it('guarda las respuestas y va a la cámara', () => {
    const elemento = crear();
    escribir(elemento, '#\\30 27', '45000');
    opcion(elemento, 'NO').click();
    escribir(elemento, 'textarea#CartaDanio', '  Sin daños  ');
    elemento.querySelector<HTMLButtonElement>('button[type=submit]')!.click();

    expect(store.dispatch).toHaveBeenCalledWith(
      InspeccionActions.guardarRespuestas({ respuestas: { '027': '45000', '006': 'NO', CartaDanio: 'Sin daños' } })
    );
    expect(router.navigate).toHaveBeenCalledWith(['/camera-capture']);
  });

  it('al volver a editar muestra las respuestas anteriores', () => {
    const elemento = crear(estadoRaiz(inspeccionLista({ respuestas: { '027': '1000', '006': 'SI', CartaDanio: 'Rayón' } })));
    fixture.detectChanges();

    expect(elemento.querySelector<HTMLInputElement>('#\\30 27')!.value).toBe('1000');
    expect(opcion(elemento, 'SI').checked).toBeTrue();
  });
});
