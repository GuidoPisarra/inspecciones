import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { combineLatest, take } from 'rxjs';
import { EstadoSubida } from '../camera-capture/models/ImagenVehiculo';
import { Toma, TOMAS } from '../camera-capture/models/tomas';
import { ImagenVehiculoActions } from '../camera-capture/store/actions/imagen-vehiculo.actions';
import {
  selectErroresSubida,
  selectEstadosSubida,
  selectImagenesPorToma,
  selectImagenVehiculo,
  selectLecturasPatente,
  selectResumenEnvio,
} from '../camera-capture/store/selectors/imagen-vehiculo.selector';
import { InspeccionActions } from '../../../core/store/inspeccion/inspeccion.actions';
import { EstadoInspeccion } from '../../../core/store/inspeccion/inspeccion.reducer';
import {
  selectDatosInspeccion,
  selectErrorInspeccion,
  selectEstadoInspeccion,
  selectInspeccionId,
} from '../../../core/store/inspeccion/inspeccion.selectors';
import { ConfirmacionService } from '../../../core/services/confirmacion.service';

const TEXTO_ESTADO: Record<EstadoSubida, string> = {
  pendiente: 'Lista para enviar',
  subiendo: 'Enviando…',
  subida: 'Enviada',
  error: 'No se pudo enviar',
};

@Component({
  selector: 'app-finish',
  standalone: false,
  templateUrl: './finish.component.html',
  styleUrl: './finish.component.scss'
})
export class FinishComponent {
  protected readonly tomas = TOMAS;
  private readonly store = inject(Store);

  protected readonly vm$ = combineLatest({
    id: this.store.select(selectInspeccionId),
    datos: this.store.select(selectDatosInspeccion),
    estadoInspeccion: this.store.select(selectEstadoInspeccion),
    errorInspeccion: this.store.select(selectErrorInspeccion),
    imagenesPorToma: this.store.select(selectImagenesPorToma),
    estados: this.store.select(selectEstadosSubida),
    errores: this.store.select(selectErroresSubida),
    patentes: this.store.select(selectLecturasPatente),
    resumen: this.store.select(selectResumenEnvio),
  });

  constructor(
    private router: Router,
    private confirmacion: ConfirmacionService,
  ) { }

  protected editable(estado: EstadoInspeccion): boolean {
    return estado === 'borrador' || estado === 'error-datos';
  }

  protected textoEstado(estado: EstadoSubida | undefined): string {
    return estado ? TEXTO_ESTADO[estado] : '';
  }

  protected async enviar(): Promise<void> {
    const ok = await this.confirmacion.confirmar({
      titulo: '¿Enviar la inspección?',
      mensaje: 'Una vez enviada no vas a poder modificar los datos ni las fotos.',
      aceptar: 'Enviar',
    });
    if (ok) this.store.dispatch(InspeccionActions.enviar());
  }

  protected reintentar(id: string): void {
    this.store.dispatch(ImagenVehiculoActions.subirImagen({ id }));
  }

  protected reintentarFallidas(estados: Record<string, EstadoSubida>): void {
    Object.entries(estados)
      .filter(([, estado]) => estado === 'error')
      .forEach(([id]) => this.reintentar(id));
  }

  protected repetirFoto(toma: Toma): void {
    this.router.navigate(['/camera-capture'], { queryParams: { toma: toma.id } });
  }

  protected editarDatos(): void {
    this.router.navigate(['/formulario']);
  }

  protected nuevaInspeccion(): void {
    // Libera la memoria de las fotos antes de empezar de nuevo
    this.store.select(selectImagenVehiculo).pipe(take(1)).subscribe((imagenes) => {
      imagenes.forEach((imagen) => URL.revokeObjectURL(imagen.url));
      this.store.dispatch(ImagenVehiculoActions.limpiarImagenes());
      this.router.navigate(['/inicio']);
    });
  }
}
