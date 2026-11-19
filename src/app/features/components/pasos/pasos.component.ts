import { Component, Input } from '@angular/core';

export const PASOS = ['Datos del vehículo', 'Fotos', 'Revisión y envío'];

@Component({
  selector: 'app-pasos',
  standalone: false,
  templateUrl: './pasos.component.html',
  styleUrl: './pasos.component.scss'
})
export class PasosComponent {
  @Input({ required: true }) actual = 1;
  protected readonly pasos = PASOS;
}
