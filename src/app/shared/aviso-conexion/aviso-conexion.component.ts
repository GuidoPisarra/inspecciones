import { Component } from '@angular/core';
import { ConexionService } from '../../core/services/conexion.service';

/** Franja fija que aparece mientras el celular no tiene conexión. */
@Component({
  selector: 'app-aviso-conexion',
  standalone: false,
  templateUrl: './aviso-conexion.component.html',
  styleUrl: './aviso-conexion.component.scss'
})
export class AvisoConexionComponent {
  constructor(protected conexion: ConexionService) { }
}
