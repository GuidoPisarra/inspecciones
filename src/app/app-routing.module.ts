import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { InicioComponent } from './features/components/inicio/inicio.component';
import { FormularioPreguntasComponent } from './features/components/formulario-preguntas/formulario-preguntas.component';
import { CameraCaptureComponent } from './features/components/camera-capture/camera-capture.component';
import { FinishComponent } from './features/components/finish/finish.component';
import { datosCompletosGuard, fotosCompletasGuard, inspeccionIniciadaGuard } from './core/guards/inspeccion.guards';

// El backend redirige a URL_REDIRECCION_FRONT?id=<hash>&...; cualquier ruta desconocida
// (ej. /home) termina en el inicio conservando la query.
const routes: Routes = [
  { path: '', redirectTo: 'inicio', pathMatch: 'full' },
  { path: 'inicio', component: InicioComponent },
  { path: 'formulario', component: FormularioPreguntasComponent, canActivate: [inspeccionIniciadaGuard] },
  { path: 'camera-capture', component: CameraCaptureComponent, canActivate: [datosCompletosGuard] },
  { path: 'finish', component: FinishComponent, canActivate: [fotosCompletasGuard] },
  { path: '**', redirectTo: 'inicio' },

];
@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})
export class AppRoutingModule { }
