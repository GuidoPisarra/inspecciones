import { Component, ElementRef, OnInit } from '@angular/core';
import { FormControl, FormGroup, ValidatorFn, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { combineLatest, take } from 'rxjs';
import { Pregunta, Respuestas } from '../../../core/models/inspeccion';
import { InspeccionActions } from '../../../core/store/inspeccion/inspeccion.actions';
import { selectPreguntas, selectRespuestas } from '../../../core/store/inspeccion/inspeccion.selectors';

/** Hasta 7 dígitos, sin puntos ni espacios */
const SOLO_NUMEROS = /^\d{1,7}$/;

function validadores(pregunta: Pregunta): ValidatorFn[] {
  const lista: ValidatorFn[] = [Validators.required];
  if (pregunta.tipo === 'numero') lista.push(Validators.pattern(SOLO_NUMEROS));
  if (pregunta.maxLength) lista.push(Validators.maxLength(pregunta.maxLength));
  return lista;
}

@Component({
  selector: 'app-formulario-preguntas',
  standalone: false,
  templateUrl: './formulario-preguntas.component.html',
  styleUrl: './formulario-preguntas.component.scss',
})
export class FormularioPreguntasComponent implements OnInit {
  protected formulario = new FormGroup<Record<string, FormControl<string>>>({});
  protected preguntas: Pregunta[] = [];

  constructor(
    private router: Router,
    private store: Store,
    private elemento: ElementRef<HTMLElement>,
  ) { }

  ngOnInit(): void {
    combineLatest([this.store.select(selectPreguntas), this.store.select(selectRespuestas)])
      .pipe(take(1))
      .subscribe(([preguntas, respuestas]) => {
        this.preguntas = preguntas;
        // Si vuelve a editar, se cargan las respuestas que ya había dado
        preguntas.forEach((pregunta) =>
          this.formulario.addControl(pregunta.id, new FormControl(respuestas?.[pregunta.id] ?? '', {
            nonNullable: true,
            validators: validadores(pregunta),
          }))
        );
      });
  }

  protected restantes(pregunta: Pregunta): number {
    return (pregunta.maxLength ?? 0) - (this.formulario.get(pregunta.id)?.value ?? '').length;
  }

  protected mostrarError(id: string, error: string): boolean {
    const control = this.formulario.get(id);
    return !!control && control.touched && control.hasError(error);
  }

  protected continuar(): void {
    this.formulario.markAllAsTouched();
    if (this.formulario.invalid) {
      // En pantallas chicas el error puede quedar fuera de la vista
      setTimeout(() => this.elemento.nativeElement.querySelector('.error')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
      return;
    }

    const respuestas: Respuestas = {};
    this.preguntas.forEach((pregunta) => (respuestas[pregunta.id] = String(this.formulario.get(pregunta.id)?.value ?? '').trim()));
    this.store.dispatch(InspeccionActions.guardarRespuestas({ respuestas }));
    this.router.navigate(['/camera-capture']);
  }
}
