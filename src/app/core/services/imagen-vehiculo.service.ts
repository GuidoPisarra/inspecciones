import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { ImagenVehiculo, LecturaPatente } from '../../features/components/camera-capture/models/ImagenVehiculo';
import { DatosInspeccion } from '../models/inspeccion';

/**
 * Endpoints que espera la app (a confirmar con el backend):
 *  - POST {baseURL}/inspecciones   JSON con los datos del formulario.
 *  - POST {baseURL}/agregarImagen  multipart/form-data con cada foto y sus metadatos.
 */
@Injectable({
  providedIn: 'root'
})
export class ImagenVehiculoService {
  private baseURL = environment.baseURL;

  constructor(
    private _httpClient: HttpClient
  ) { }

  enviarDatos(inspeccionId: string, datos: DatosInspeccion, fechaInicio: string | null): Observable<unknown> {
    return this._httpClient.post(`${this.baseURL}/inspecciones`, {
      id: inspeccionId,
      ...datos,
      fechaInicio,
      fechaEnvio: new Date().toISOString(),
    });
  }

  /** Sube la foto como multipart/form-data (un File no se puede mandar como JSON). */
  subirImagen(inspeccionId: string, imagen: ImagenVehiculo, lectura: LecturaPatente | null): Observable<unknown> {
    const formData = new FormData();
    formData.append('inspeccionId', inspeccionId);
    formData.append('imagenId', imagen.id);
    formData.append('toma', imagen.toma);
    formData.append('archivo', imagen.archivo, imagen.archivo.name);
    formData.append('fecha', imagen.fecha);
    formData.append('ancho', String(imagen.ancho));
    formData.append('alto', String(imagen.alto));
    formData.append('brillo', String(imagen.calidad.brillo));
    formData.append('nitidez', String(imagen.calidad.nitidez));
    if (imagen.deteccion) {
      formData.append('clase', imagen.deteccion.clase);
      formData.append('confianza', String(imagen.deteccion.confianza));
    }
    if (imagen.ubicacion) {
      formData.append('latitud', String(imagen.ubicacion.latitud));
      formData.append('longitud', String(imagen.ubicacion.longitud));
      formData.append('precisionUbicacion', String(imagen.ubicacion.precision));
    }
    if (lectura?.texto) {
      formData.append('patenteDetectada', lectura.texto);
    }
    return this._httpClient.post(`${this.baseURL}/agregarImagen`, formData);
  }

}
