import { Component, OnInit } from '@angular/core';
import { AbstractControl, FormBuilder, FormGroup, ValidationErrors, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { take } from 'rxjs';
import { DatosInspeccion, normalizarPatente, PATENTE_REGEX } from '../../../core/models/inspeccion';
import { DetectorVehiculoService } from '../../../core/services/detector-vehiculo.service';
import { InspeccionActions } from '../../../core/store/inspeccion/inspeccion.actions';
import { selectDatosInspeccion } from '../../../core/store/inspeccion/inspeccion.selectors';

export const MAX_CARTA_DANIO = 250;

function patenteValidator(control: AbstractControl): ValidationErrors | null {
  const valor = normalizarPatente(control.value ?? '');
  if (!valor) return null; // de eso se encarga "required"
  return PATENTE_REGEX.test(valor) ? null : { patente: true };
}

@Component({
  selector: 'app-formulario-preguntas',
  standalone: false,
  templateUrl: './formulario-preguntas.component.html',
  styleUrl: './formulario-preguntas.component.scss',
})
export class FormularioPreguntasComponent implements OnInit {
  formulario: FormGroup;
  protected readonly maxCartaDanio = MAX_CARTA_DANIO;

  constructor(
    private formBuilder: FormBuilder,
    private router: Router,
    private store: Store,
    private detector: DetectorVehiculoService,
  ) {
    this.formulario = this.formBuilder.group({
      poliza: ['', [Validators.required, Validators.maxLength(30)]],
      patente: ['', [Validators.required, patenteValidator]],
      kilometraje: [null as number | null, [Validators.required, Validators.min(0), Validators.max(2000000)]],
      tieneVtv: [false],
      cartaDanio: ['', [Validators.required, Validators.maxLength(MAX_CARTA_DANIO)]],
    });
  }

  ngOnInit(): void {
    // Precarga el detector mientras el usuario completa el formulario
    this.detector.cargar().catch(() => { /* se reintenta en la cámara */ });

    // Si vuelve a editar, se cargan los datos que ya había ingresado
    this.store.select(selectDatosInspeccion).pipe(take(1)).subscribe((datos) => {
      if (datos) this.formulario.patchValue(datos);
    });
  }

  protected get caracteresRestantes(): number {
    return MAX_CARTA_DANIO - (this.formulario.get('cartaDanio')?.value ?? '').length;
  }

  protected mostrarError(campo: string, error: string): boolean {
    const control = this.formulario.get(campo);
    return !!control && control.touched && control.hasError(error);
  }

  protected normalizarPatenteInput(): void {
    const control = this.formulario.get('patente');
    if (control) control.setValue(normalizarPatente(control.value ?? ''), { emitEvent: false });
  }

  goToCameraCapture() {
    this.formulario.markAllAsTouched();
    if (this.formulario.invalid) return;

    const valor = this.formulario.getRawValue();
    const datos: DatosInspeccion = {
      poliza: String(valor.poliza).trim(),
      patente: normalizarPatente(valor.patente),
      kilometraje: Number(valor.kilometraje),
      tieneVtv: !!valor.tieneVtv,
      cartaDanio: String(valor.cartaDanio).trim(),
    };
    this.store.dispatch(InspeccionActions.guardarDatos({ datos }));
    this.router.navigate(['/camera-capture']);
  }
}
