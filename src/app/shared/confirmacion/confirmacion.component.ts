import { Component } from '@angular/core';
import { ConfirmacionService } from '../../core/services/confirmacion.service';

@Component({
  selector: 'app-confirmacion',
  standalone: false,
  templateUrl: './confirmacion.component.html',
  styleUrl: './confirmacion.component.scss'
})
export class ConfirmacionComponent {
  constructor(protected servicio: ConfirmacionService) { }
}
