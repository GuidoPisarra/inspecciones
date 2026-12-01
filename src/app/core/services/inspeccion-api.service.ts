import { Inject, Injectable } from '@angular/core';
import { HttpClient, HttpEventType } from '@angular/common/http';
import { catchError, filter, from, map, Observable, retry, switchMap, throwError, timer } from 'rxjs';
import { environment } from '../../../environments/environment';
import { DatosEnlace, Pregunta, Respuestas } from '../models/inspeccion';
import { Toma } from '../../features/components/camera-capture/models/tomas';
import { ImagenVehiculo } from '../../features/components/camera-capture/models/ImagenVehiculo';
import { codigoErrorEnlace, errorDeEnvio, leerRespuestaBackend, RespuestaBackend } from '../utils/errores';
import { ESPERA_REINTENTO_MS, esErrorTransitorio, esperaCreciente, MAX_REINTENTOS } from '../utils/reintentos';

export interface FotoParaEnviar {
  toma: Toma;
  imagen: ImagenVehiculo;
}

export interface EnvioInspeccion {
  inspeccion: string;
  rama: string;
  preguntas: Pregunta[];
  respuestas: Respuestas;
  fotos: FotoParaEnviar[];
}

export type EventoEnvio = { tipo: 'progreso'; porcentaje: number } | { tipo: 'enviada' };

function leerComoDataUrl(archivo: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = () => resolve(lector.result as string);
    lector.onerror = () => reject(lector.error ?? new Error('No se pudo leer la foto'));
    lector.readAsDataURL(archivo);
  });
}

/**
 * Arma el multipart de /api/grabar_inspeccion
 * El backend espera que el contenido de cada archivo sea el dataURL en texto, no el JPEG binario.
 */
export async function armarFormData(envio: EnvioInspeccion): Promise<FormData> {
  const formData = new FormData();
  formData.append('rama', envio.rama);
  formData.append('inspeccion', envio.inspeccion);
  formData.append('carga_imagenes', 'true');

  for (const [i, { toma, imagen }] of envio.fotos.entries()) {
    const campo = `imagenes[${i}]`;
    const dataUrl = await leerComoDataUrl(imagen.archivo);
    formData.append(`${campo}[id]`, toma.id);
    formData.append(`${campo}[link]`, '');
    // El backend usa la descripción como nombre del archivo: tiene que ser única por inspección
    formData.append(`${campo}[descripcion]`, toma.titulo);
    formData.append(`${campo}[latitud]`, imagen.ubicacion ? String(imagen.ubicacion.latitud) : '');
    formData.append(`${campo}[longitud]`, imagen.ubicacion ? String(imagen.ubicacion.longitud) : '');
    formData.append(`${campo}[direccion]`, '');
    formData.append(`${campo}[localidad]`, '');
    formData.append(`${campo}[provincia]`, '');
    formData.append(`${campo}[info_fraude]`, '');
    formData.append(`${campo}[file]`, new File([dataUrl], `${toma.id}.jpg`, { type: 'image/jpeg' }));
  }

  envio.preguntas.forEach((pregunta, i) => {
    const campo = `preguntas[${i}]`;
    formData.append(`${campo}[id]`, pregunta.id);
    formData.append(`${campo}[descripcion]`, pregunta.descripcion);
    formData.append(`${campo}[respuesta]`, envio.respuestas[pregunta.id] ?? '');
    formData.append(`${campo}[observacion]`, '');
  });

  return formData;
}

@Injectable({ providedIn: 'root' })
export class InspeccionApiService {
  private readonly baseURL = environment.baseURL;

  constructor(
    private http: HttpClient,
    @Inject(ESPERA_REINTENTO_MS) private esperaReintento: number,
  ) { }

  /**
   * Valida el link y trae etapas y preguntas. Si falla, emite un CodigoEnlace.
   * Ante cortes o errores del servidor reintenta con espera creciente; un rechazo del link no se reintenta.
   */
  solicitarDatos(hash: string): Observable<DatosEnlace> {
    return this.http
      .post<RespuestaBackend<DatosEnlace>>(`${this.baseURL}/api/autoinspeccion/datos`, { id: hash, telefono: '' })
      .pipe(
        retry({
          count: MAX_REINTENTOS,
          delay: (error, intento) =>
            esErrorTransitorio(error) ? timer(esperaCreciente(this.esperaReintento, intento)) : throwError(() => error),
        }),
        map((respuesta) => {
          if (!respuesta?.datos?.informacion || !respuesta.datos.preguntas) throw new Error('Respuesta inesperada');
          return respuesta.datos;
        }),
        catchError((error) => throwError(() => codigoErrorEnlace(error)))
      );
  }

  /** Envía la inspección completa. Emite el progreso de la subida y, al final, "enviada". Si falla, emite un ErrorEnvio. */
  grabarInspeccion(envio: EnvioInspeccion): Observable<EventoEnvio> {
    return from(armarFormData(envio)).pipe(
      switchMap((formData) =>
        this.http.post(`${this.baseURL}/api/autoinspeccion/grabar`, formData, {
          observe: 'events',
          reportProgress: true,
          responseType: 'text',
        })
      ),
      filter((evento) => evento.type === HttpEventType.UploadProgress || evento.type === HttpEventType.Response),
      map((evento): EventoEnvio => {
        if (evento.type === HttpEventType.UploadProgress) {
          return { tipo: 'progreso', porcentaje: evento.total ? Math.round((evento.loaded / evento.total) * 100) : 0 };
        }
        const respuesta = leerRespuestaBackend(evento.type === HttpEventType.Response ? evento.body : null);
        if (!respuesta || respuesta.errores.length > 0) throw respuesta ? JSON.stringify(respuesta) : 'Respuesta inesperada';
        return { tipo: 'enviada' };
      }),
      catchError((error) => throwError(() => errorDeEnvio(error)))
    );
  }

  /**
   * Sube una foto apenas se acepta (/recepcion/foto). Es idempotente: el id de la foto lo genera el celular
   * y el backend no la vuelve a procesar si ya la tiene. Reintenta ante cortes; si falla, emite un ErrorEnvio.
   */
  subirFoto(hash: string, imagen: ImagenVehiculo): Observable<void> {
    const formData = new FormData();
    formData.append('id', hash);
    formData.append('toma', imagen.toma);
    formData.append('foto_id', imagen.id);
    formData.append('archivo', imagen.archivo, `${imagen.toma}.jpg`);
    formData.append('fecha_captura', imagen.fecha);
    if (imagen.ubicacion) {
      formData.append('latitud', String(imagen.ubicacion.latitud));
      formData.append('longitud', String(imagen.ubicacion.longitud));
      formData.append('precision', String(imagen.ubicacion.precision));
    }
    // Lo que calculó el celular, para la validación del servidor (fase 5)
    formData.append('metadatos', JSON.stringify({
      calidad: imagen.calidad,
      deteccion: imagen.deteccion,
      ancho: imagen.ancho,
      alto: imagen.alto,
    }));

    return this.http.post(`${this.baseURL}/api/autoinspeccion/foto`, formData).pipe(
      this.reintentarSiEsTransitorio(),
      map(() => undefined),
      catchError((error) => throwError(() => errorDeEnvio(error)))
    );
  }

  /** Confirma la inspección (/recepcion/confirmar). Idempotente: confirmar dos veces no duplica. */
  confirmar(hash: string, preguntas: Pregunta[], respuestas: Respuestas): Observable<void> {
    const cuerpo = {
      id: hash,
      preguntas: preguntas.map((pregunta) => ({ id: pregunta.id, respuesta: respuestas[pregunta.id] ?? '' })),
    };
    return this.http.post(`${this.baseURL}/api/autoinspeccion/confirmar`, cuerpo).pipe(
      this.reintentarSiEsTransitorio(),
      map(() => undefined),
      catchError((error) => throwError(() => errorDeEnvio(error)))
    );
  }

  private reintentarSiEsTransitorio<T>() {
    return retry<T>({
      count: MAX_REINTENTOS,
      delay: (error, intento) =>
        esErrorTransitorio(error) ? timer(esperaCreciente(this.esperaReintento, intento)) : throwError(() => error),
    });
  }
}
