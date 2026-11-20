import { LOCALE_ID, NgModule } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeEsAr from '@angular/common/locales/es-AR';
import { BrowserModule } from '@angular/platform-browser';
import { AppRoutingModule } from './app-routing.module';
import { AppComponent } from './app.component';
import { provideHttpClient } from '@angular/common/http';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { StoreModule } from '@ngrx/store';
import { EffectsModule } from '@ngrx/effects';
import { InicioComponent } from './features/components/inicio/inicio.component';
import { FeatureModule } from "./features/feature.module";
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { StoreDevtoolsModule } from '@ngrx/store-devtools';
import { RootReducer } from './features/components/camera-capture/store';
import { environment } from '../environments/environment';
import { InspeccionEffects } from './core/store/inspeccion/inspeccion.effects';
import { PersistenciaEffects } from './core/store/inspeccion/persistencia.effects';
import { SubidaEffects } from './core/store/inspeccion/subida.effects';
import { ConfirmacionComponent } from './shared/confirmacion/confirmacion.component';
import { AvisoConexionComponent } from './shared/aviso-conexion/aviso-conexion.component';

registerLocaleData(localeEsAr);


@NgModule({
  declarations: [
    AppComponent,
    InicioComponent,
    ConfirmacionComponent,
    AvisoConexionComponent,
  ],
  imports: [
    BrowserModule,
    AppRoutingModule,
    StoreModule.forRoot(RootReducer, {}),
    EffectsModule.forRoot([InspeccionEffects, PersistenciaEffects, SubidaEffects]),
    StoreDevtoolsModule.instrument({ maxAge: 25, logOnly: environment.production }),
    FeatureModule,
    MatSlideToggleModule
  ],
  providers: [
    { provide: LOCALE_ID, useValue: 'es-AR' },
    provideAnimationsAsync(),
    // Sin withFetch(): fetch no informa el progreso de subida que se muestra al enviar
    provideHttpClient()],
  bootstrap: [AppComponent],

})
export class AppModule { }
