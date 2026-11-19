import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { DetectorVehiculoService } from '../../../core/services/detector-vehiculo.service';
import { InspeccionActions } from '../../../core/store/inspeccion/inspeccion.actions';
import { crearId } from '../../../core/utils/id';

@Component({
  selector: 'app-inicio',
  templateUrl: './inicio.component.html',
  styleUrl: './inicio.component.scss',
  standalone: false
})
export class InicioComponent {
  protected autoImage: string = 'assets/images/auto-detras-inicio.png';

  constructor(
    private route: Router,
    private store: Store,
    private detector: DetectorVehiculoService,
  ) { }

  start(): void {
    // Empieza a cargar el detector de vehículos en segundo plano
    this.detector.cargar().catch(() => { /* se reintenta más adelante */ });
    this.store.dispatch(InspeccionActions.iniciar({ id: crearId(), fecha: new Date().toISOString() }));
    this.route.navigate(['/formulario']);
  }
}
