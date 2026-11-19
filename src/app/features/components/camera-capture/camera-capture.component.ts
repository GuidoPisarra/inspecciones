import { Component, ElementRef, NgZone, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { Subscription } from 'rxjs';
import { CalidadImagen, DeteccionVehiculo, ImagenVehiculo, Ubicacion } from './models/ImagenVehiculo';
import { Toma, TomaId, TOMAS } from './models/tomas';
import { ImagenVehiculoActions } from './store/actions/imagen-vehiculo.actions';
import { selectImagenesPorToma } from './store/selectors/imagen-vehiculo.selector';
import { selectDatosInspeccion } from '../../../core/store/inspeccion/inspeccion.selectors';
import { DetectorVehiculoService } from '../../../core/services/detector-vehiculo.service';
import { PatenteOcrService } from '../../../core/services/patente-ocr.service';
import { ConfirmacionService } from '../../../core/services/confirmacion.service';
import { analizarCalidad } from '../../../core/utils/calidad-imagen';
import { crearId } from '../../../core/utils/id';

type Fase = 'permiso' | 'iniciando' | 'camara' | 'denegado' | 'sin-camara';
/** Resultado de la detección en vivo sobre el video */
type EstadoEnVivo = 'buscando' | 'lejos' | 'ok';

interface Previsualizacion {
  archivo: File;
  url: string;
  ancho: number;
  alto: number;
  deteccion: DeteccionVehiculo | null;
  calidad: CalidadImagen;
  /** no se pudo correr el detector */
  errorDeteccion: boolean;
}

/** Lado mayor de la foto guardada (px). Reduce mucho el peso sin perder detalle útil. */
const LADO_MAXIMO = 1600;
const CALIDAD_JPEG = 0.8;
const INTERVALO_DETECCION_MS = 700;
/** Si el vehículo ocupa menos que esto del cuadro, se pide acercarse */
const OCUPACION_MINIMA = 0.15;
const DURACION_MENSAJE_MS = 5000;

@Component({
  selector: 'app-camera-capture',
  standalone: false,
  templateUrl: './camera-capture.component.html',
  styleUrls: ['./camera-capture.component.scss']
})
export class CameraCaptureComponent implements OnInit, OnDestroy {
  protected readonly tomas = TOMAS;
  protected fase: Fase = 'permiso';
  protected tomaActual: Toma = TOMAS[0];
  protected imagenesPorToma: Partial<Record<TomaId, ImagenVehiculo>> = {};
  protected previsualizacion: Previsualizacion | null = null;
  protected analizando = false;
  protected modeloListo = false;
  protected modeloConError = false;
  protected enVivo: EstadoEnVivo = 'buscando';
  private _mensaje = '';
  private timerMensaje: ReturnType<typeof setTimeout> | null = null;
  protected esVertical = false;

  private video?: HTMLVideoElement;
  private stream: MediaStream | null = null;
  private ubicacion: Ubicacion | null = null;
  private watchId: number | null = null;
  private intervaloDeteccion: ReturnType<typeof setInterval> | null = null;
  private detectandoEnVivo = false;
  private patenteDeclarada: string | null = null;
  private subs = new Subscription();
  private mediaVertical?: MediaQueryList;
  private onCambioOrientacion = (e: MediaQueryListEvent) => this.zone.run(() => (this.esVertical = e.matches));

  /** Mensaje temporal sobre la cámara: se oculta solo después de unos segundos */
  protected get mensaje(): string {
    return this._mensaje;
  }
  protected set mensaje(texto: string) {
    this._mensaje = texto;
    if (this.timerMensaje) clearTimeout(this.timerMensaje);
    this.timerMensaje = texto ? setTimeout(() => (this._mensaje = ''), DURACION_MENSAJE_MS) : null;
  }

  @ViewChild('videoRef') set videoRef(ref: ElementRef<HTMLVideoElement> | undefined) {
    this.video = ref?.nativeElement;
    if (this.video && this.stream && this.video.srcObject !== this.stream) {
      this.video.srcObject = this.stream;
    }
  }

  constructor(
    private router: Router,
    private route: ActivatedRoute,
    private store: Store,
    private detector: DetectorVehiculoService,
    private ocr: PatenteOcrService,
    private confirmacion: ConfirmacionService,
    private zone: NgZone,
  ) { }

  ngOnInit(): void {
    this.detector.cargar()
      .then(() => (this.modeloListo = true))
      .catch((error) => {
        console.error('Error al cargar el modelo', error);
        this.modeloConError = true;
        this.mensaje = 'No se pudo cargar el detector de vehículos. Podés sacar las fotos igual, pero no se van a validar.';
      });

    this.subs.add(this.store.select(selectImagenesPorToma).subscribe((porToma) => (this.imagenesPorToma = porToma)));
    this.subs.add(this.store.select(selectDatosInspeccion).subscribe((datos) => (this.patenteDeclarada = datos?.patente ?? null)));

    // Se puede entrar con ?toma=frente para repetir una foto puntual
    const pedida = this.route.snapshot.queryParamMap.get('toma');
    this.tomaActual = TOMAS.find((t) => t.id === pedida) ?? this.primeraTomaPendiente() ?? TOMAS[0];

    this.mediaVertical = window.matchMedia('(orientation: portrait)');
    this.esVertical = this.mediaVertical.matches;
    this.mediaVertical.addEventListener('change', this.onCambioOrientacion);

    this.verificarPermiso();
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
    this.mediaVertical?.removeEventListener('change', this.onCambioOrientacion);
    if (this.intervaloDeteccion) clearInterval(this.intervaloDeteccion);
    if (this.timerMensaje) clearTimeout(this.timerMensaje);
    if (this.watchId !== null) navigator.geolocation.clearWatch(this.watchId);
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    if (this.video) this.video.srcObject = null;
    if (this.previsualizacion) URL.revokeObjectURL(this.previsualizacion.url);
    // Las demás pantallas tienen scroll: se sale de pantalla completa
    if (document.fullscreenElement) document.exitFullscreen().catch(() => { /* ignorar */ });
  }

  // ---------- Permisos y cámara ----------

  /** Si el permiso ya fue otorgado, abre la cámara directamente; si no, muestra la explicación. */
  private async verificarPermiso(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      this.fase = 'sin-camara';
      return;
    }
    try {
      const estado = await navigator.permissions?.query({ name: 'camera' as PermissionName });
      if (estado?.state === 'granted') {
        this.activarCamara();
      } else if (estado?.state === 'denied') {
        this.fase = 'denegado';
      }
    } catch {
      // Algunos navegadores no permiten consultar este permiso: se muestra la pantalla de explicación
    }
  }

  protected async activarCamara(): Promise<void> {
    this.fase = 'iniciando';
    this.mensaje = '';
    this.pantallaCompleta();
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      });
      this.fase = 'camara';
      if (this.video) this.video.srcObject = this.stream;
      this.iniciarUbicacion();
      this.iniciarDeteccionEnVivo();
    } catch (error: any) {
      console.error('Error al acceder a la cámara: ', error);
      this.fase = error?.name === 'NotFoundError' || error?.name === 'OverconstrainedError' ? 'sin-camara' : 'denegado';
    }
  }

  private iniciarUbicacion(): void {
    if (!('geolocation' in navigator) || this.watchId !== null) return;
    this.watchId = navigator.geolocation.watchPosition(
      (posicion) => {
        this.ubicacion = {
          latitud: posicion.coords.latitude,
          longitud: posicion.coords.longitude,
          precision: Math.round(posicion.coords.accuracy),
        };
      },
      (error) => console.warn('Ubicación no disponible:', error.message),
      { enableHighAccuracy: true, maximumAge: 30000, timeout: 20000 }
    );
  }

  // ---------- Detección en vivo ----------

  private iniciarDeteccionEnVivo(): void {
    if (this.intervaloDeteccion) return;
    // Fuera de la zona de Angular para no disparar detección de cambios cada 700 ms
    this.zone.runOutsideAngular(() => {
      this.intervaloDeteccion = setInterval(() => this.detectarEnVivo(), INTERVALO_DETECCION_MS);
    });
  }

  private async detectarEnVivo(): Promise<void> {
    const video = this.video;
    if (
      this.detectandoEnVivo || !this.modeloListo || this.previsualizacion || this.analizando ||
      !this.tomaActual.requiereVehiculo || !video || video.readyState < 2
    ) {
      return;
    }
    this.detectandoEnVivo = true;
    try {
      const deteccion = await this.detector.detectarVehiculo(video);
      const estado: EstadoEnVivo = !deteccion ? 'buscando' : deteccion.ocupacion < OCUPACION_MINIMA ? 'lejos' : 'ok';
      if (estado !== this.enVivo) {
        this.zone.run(() => (this.enVivo = estado));
      }
    } catch {
      // se ignora: la validación definitiva se hace al sacar la foto
    } finally {
      this.detectandoEnVivo = false;
    }
  }

  // ---------- Captura y revisión ----------

  protected get puedeCapturar(): boolean {
    return (
      this.fase === 'camara' && !this.analizando && !this.previsualizacion &&
      (!this.tomaActual.requiereVehiculo || this.modeloListo || this.modeloConError)
    );
  }

  protected async capturar(): Promise<void> {
    if (!this.puedeCapturar) return;
    const video = this.video;
    if (!video || video.readyState < 2 || !video.videoWidth) {
      this.mensaje = 'La cámara todavía no está lista.';
      return;
    }

    this.analizando = true;
    this.mensaje = '';
    try {
      const escala = Math.min(1, LADO_MAXIMO / Math.max(video.videoWidth, video.videoHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(video.videoWidth * escala);
      canvas.height = Math.round(video.videoHeight * escala);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('No se pudo crear el canvas');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const blob = await this.canvasABlob(canvas);
      const archivo = new File([blob], `${this.tomaActual.id}_${Date.now()}.jpg`, { type: 'image/jpeg' });
      const calidad = analizarCalidad(canvas);

      let deteccion: DeteccionVehiculo | null = null;
      let errorDeteccion = false;
      if (this.tomaActual.requiereVehiculo) {
        if (this.modeloListo) {
          try {
            deteccion = await this.detector.detectarVehiculo(canvas);
          } catch (error) {
            console.error('Error durante la detección:', error);
            errorDeteccion = true;
          }
        } else {
          errorDeteccion = true;
        }
      }

      this.previsualizacion = {
        archivo,
        url: URL.createObjectURL(archivo),
        ancho: canvas.width,
        alto: canvas.height,
        deteccion,
        calidad,
        errorDeteccion,
      };
    } catch (error) {
      console.error('Error al sacar la foto:', error);
      this.mensaje = 'No se pudo sacar la foto. Intentá de nuevo.';
    } finally {
      this.analizando = false;
    }
  }

  /** La toma requiere un vehículo y el detector no encontró ninguno */
  protected get fotoSinVehiculo(): boolean {
    const p = this.previsualizacion;
    return !!p && this.tomaActual.requiereVehiculo && !p.errorDeteccion && !p.deteccion;
  }

  protected get vehiculoLejos(): boolean {
    const d = this.previsualizacion?.deteccion;
    return !!d && d.ocupacion < OCUPACION_MINIMA;
  }

  protected get hayAvisos(): boolean {
    const p = this.previsualizacion;
    return !!p && (p.calidad.oscura || p.calidad.borrosa || p.errorDeteccion || this.vehiculoLejos);
  }

  protected repetirFoto(): void {
    if (this.previsualizacion) URL.revokeObjectURL(this.previsualizacion.url);
    this.previsualizacion = null;
  }

  protected aceptarFoto(): void {
    const p = this.previsualizacion;
    if (!p || this.fotoSinVehiculo) return;

    const toma = this.tomaActual;
    const anterior = this.imagenesPorToma[toma.id];
    if (anterior) URL.revokeObjectURL(anterior.url);

    const imagen: ImagenVehiculo = {
      id: crearId(),
      toma: toma.id,
      archivo: p.archivo,
      url: p.url,
      deteccion: p.deteccion,
      calidad: p.calidad,
      fecha: new Date().toISOString(),
      ubicacion: this.ubicacion,
      ancho: p.ancho,
      alto: p.alto,
    };
    this.store.dispatch(ImagenVehiculoActions.agregarImagen({ imagen }));
    this.previsualizacion = null;

    if (toma.leerPatente) this.leerPatente(imagen);

    const siguiente = TOMAS.find((t) => t.id !== toma.id && !this.imagenesPorToma[t.id]);
    if (siguiente) {
      this.seleccionarToma(siguiente);
    } else {
      this.mensaje = '¡Listo! Ya tenés todas las fotos. Tocá "Continuar".';
    }
  }

  /** Lee la patente en segundo plano y la compara con la declarada en el formulario. */
  private async leerPatente(imagen: ImagenVehiculo): Promise<void> {
    const id = imagen.id;
    this.store.dispatch(ImagenVehiculoActions.lecturaPatente({ id, lectura: { estado: 'leyendo', texto: null, coincide: null } }));
    try {
      const texto = await this.ocr.leerPatente(imagen.archivo);
      const coincide = texto && this.patenteDeclarada ? texto === this.patenteDeclarada : null;
      this.store.dispatch(ImagenVehiculoActions.lecturaPatente({
        id,
        lectura: { estado: texto ? 'leida' : 'no-leida', texto, coincide },
      }));
    } catch (error) {
      console.warn('No se pudo leer la patente:', error);
      this.store.dispatch(ImagenVehiculoActions.lecturaPatente({ id, lectura: { estado: 'no-leida', texto: null, coincide: null } }));
    }
  }

  // ---------- Navegación entre tomas ----------

  protected get indiceTomaActual(): number {
    return TOMAS.indexOf(this.tomaActual) + 1;
  }

  protected get cantidadFotos(): number {
    return TOMAS.filter((t) => !!this.imagenesPorToma[t.id]).length;
  }

  protected get nombresTomas(): string {
    return TOMAS.map((t) => t.titulo.toLowerCase()).join(', ');
  }

  private primeraTomaPendiente(): Toma | null {
    return TOMAS.find((t) => !this.imagenesPorToma[t.id]) ?? null;
  }

  protected seleccionarToma(toma: Toma): void {
    if (this.previsualizacion) return;
    this.tomaActual = toma;
    this.enVivo = 'buscando';
    this.mensaje = '';
  }

  protected async eliminarFoto(toma: Toma, evento?: Event): Promise<void> {
    evento?.stopPropagation();
    const imagen = this.imagenesPorToma[toma.id];
    if (!imagen) return;
    const ok = await this.confirmacion.confirmar({
      titulo: '¿Borrar esta foto?',
      mensaje: `Se va a borrar la foto "${toma.titulo}".`,
      aceptar: 'Borrar',
      peligro: true,
    });
    if (!ok) return;
    URL.revokeObjectURL(imagen.url);
    this.store.dispatch(ImagenVehiculoActions.eliminarImagen({ id: imagen.id }));
    this.seleccionarToma(toma);
  }

  protected async limpiarTodo(): Promise<void> {
    if (this.cantidadFotos === 0) return;
    const ok = await this.confirmacion.confirmar({
      titulo: '¿Borrar todas las fotos?',
      mensaje: 'Se van a borrar todas las fotos que sacaste y vas a tener que empezar de nuevo.',
      aceptar: 'Borrar todo',
      peligro: true,
    });
    if (!ok) return;
    Object.values(this.imagenesPorToma).forEach((imagen) => imagen && URL.revokeObjectURL(imagen.url));
    this.store.dispatch(ImagenVehiculoActions.limpiarImagenes());
    this.seleccionarToma(TOMAS[0]);
  }

  protected continuar(): void {
    const pendiente = this.primeraTomaPendiente();
    if (!pendiente) {
      this.router.navigate(['/finish']);
      return;
    }
    this.seleccionarToma(pendiente);
    this.mensaje = `Te falta la foto: ${pendiente.titulo}.`;
  }

  // ---------- Utilidades ----------

  private canvasABlob(canvas: HTMLCanvasElement): Promise<Blob> {
    return new Promise((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No se pudo generar la imagen'))), 'image/jpeg', CALIDAD_JPEG)
    );
  }

  /** Pantalla completa + intento de bloquear en horizontal (en iOS no está soportado y se ignora). */
  private pantallaCompleta(): void {
    const elemento = document.documentElement as any;
    const pedirPantallaCompleta = elemento.requestFullscreen ?? elemento.webkitRequestFullscreen;
    if (document.fullscreenElement || !pedirPantallaCompleta) return;
    try {
      Promise.resolve(pedirPantallaCompleta.call(elemento))
        .then(() => (screen.orientation as any)?.lock?.('landscape'))
        .catch(() => { /* no soportado */ });
    } catch {
      /* no soportado */
    }
  }
}
