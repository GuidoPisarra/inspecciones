import { Inject, Injectable, InjectionToken } from '@angular/core';
import { DatosEnlace, Respuestas } from '../models/inspeccion';
import { ImagenVehiculo } from '../../features/components/camera-capture/models/ImagenVehiculo';

/**
 * Versión del formato de lo que se guarda. Si cambia la forma de InspeccionGuardada o FotoGuardada,
 * se sube este número: lo guardado con otra versión se descarta al leerlo.
 */
export const ESQUEMA_DATOS = 1;

/** Lo guardado se borra si no se tocó en estos días (el link dura bastante menos). */
export const DIAS_RETENCION = 7;

export const NOMBRE_BASE_DATOS = new InjectionToken<string>('NOMBRE_BASE_DATOS', {
  providedIn: 'root',
  factory: () => 'lps-inspecciones',
});

const VERSION_BASE = 1;
const INSPECCIONES = 'inspecciones';
const FOTOS = 'fotos';

export interface InspeccionGuardada {
  hash: string;
  esquema: number;
  actualizado: string;
  /** copia de /solicitar_datos, para poder retomar sin conexión */
  datos: DatosEnlace | null;
  respuestas: Respuestas | null;
  /** un envío anterior se cortó: no sabemos si llegó */
  huboCorte: boolean;
  /** se cerró la página mientras se enviaba */
  envioEnCurso: boolean;
}

interface FotoGuardada {
  id: string;
  hash: string;
  esquema: number;
  toma: string;
  /** Blob; ArrayBuffer si el navegador no permite guardar Blobs en IndexedDB */
  contenido: Blob | ArrayBuffer;
  tipo: string;
  nombre: string;
  deteccion: ImagenVehiculo['deteccion'];
  calidad: ImagenVehiculo['calidad'];
  fecha: string;
  ubicacion: ImagenVehiculo['ubicacion'];
  ancho: number;
  alto: number;
}

/** La foto restaurada, sin la URL para mostrarla (la crea quien la usa). */
export type ImagenGuardada = Omit<ImagenVehiculo, 'url'>;

export interface ProgresoGuardado {
  inspeccion: InspeccionGuardada;
  imagenes: ImagenGuardada[];
}

function promesa<T>(pedido: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    pedido.onsuccess = () => resolve(pedido.result);
    pedido.onerror = () => reject(pedido.error);
  });
}

function terminada(transaccion: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaccion.oncomplete = () => resolve();
    transaccion.onerror = () => reject(transaccion.error);
    transaccion.onabort = () => reject(transaccion.error);
  });
}

/**
 * Guarda el avance de la inspección en IndexedDB para que un corte de señal, una recarga
 * o cerrar la página no haga perder lo hecho. Si IndexedDB no está disponible (algunos modos
 * privados), todas las operaciones fallan en silencio y la app sigue funcionando sin guardar.
 */
@Injectable({ providedIn: 'root' })
export class PersistenciaService {
  private base?: Promise<IDBDatabase>;

  constructor(@Inject(NOMBRE_BASE_DATOS) private readonly nombre: string) { }

  private abrir(): Promise<IDBDatabase> {
    if (!this.base) {
      this.base = new Promise<IDBDatabase>((resolve, reject) => {
        if (typeof indexedDB === 'undefined') {
          reject(new Error('IndexedDB no disponible'));
          return;
        }
        const pedido = indexedDB.open(this.nombre, VERSION_BASE);
        pedido.onupgradeneeded = () => {
          const base = pedido.result;
          if (!base.objectStoreNames.contains(INSPECCIONES)) base.createObjectStore(INSPECCIONES, { keyPath: 'hash' });
          if (!base.objectStoreNames.contains(FOTOS)) {
            base.createObjectStore(FOTOS, { keyPath: 'id' }).createIndex('hash', 'hash');
          }
        };
        pedido.onsuccess = () => resolve(pedido.result);
        pedido.onerror = () => reject(pedido.error);
        pedido.onblocked = () => reject(new Error('IndexedDB bloqueada'));
      }).catch((error) => {
        this.base = undefined;
        throw error;
      });
    }
    return this.base;
  }

  /** Actualiza los campos indicados de la inspección (crea el registro si no existe). */
  async guardarInspeccion(hash: string, cambios: Partial<Omit<InspeccionGuardada, 'hash' | 'esquema' | 'actualizado'>>): Promise<void> {
    try {
      const base = await this.abrir();
      const transaccion = base.transaction(INSPECCIONES, 'readwrite');
      const almacen = transaccion.objectStore(INSPECCIONES);
      const anterior = await promesa<InspeccionGuardada | undefined>(almacen.get(hash));
      const vigente = anterior?.esquema === ESQUEMA_DATOS ? anterior : undefined;
      const registro: InspeccionGuardada = {
        datos: null,
        respuestas: null,
        huboCorte: false,
        envioEnCurso: false,
        ...vigente,
        ...cambios,
        hash,
        esquema: ESQUEMA_DATOS,
        actualizado: new Date().toISOString(),
      };
      almacen.put(registro);
      await terminada(transaccion);
    } catch {
      // sin persistencia: la inspección sigue en memoria
    }
  }

  async guardarFoto(hash: string, imagen: ImagenVehiculo): Promise<void> {
    const foto: FotoGuardada = {
      id: imagen.id,
      hash,
      esquema: ESQUEMA_DATOS,
      toma: imagen.toma,
      contenido: imagen.archivo,
      tipo: imagen.archivo.type,
      nombre: imagen.archivo.name,
      deteccion: imagen.deteccion,
      calidad: imagen.calidad,
      fecha: imagen.fecha,
      ubicacion: imagen.ubicacion,
      ancho: imagen.ancho,
      alto: imagen.alto,
    };
    try {
      await this.ponerFoto(hash, foto);
    } catch {
      try {
        // Algunos Safari viejos no guardan Blobs en IndexedDB: se guardan los bytes
        await this.ponerFoto(hash, { ...foto, contenido: await imagen.archivo.arrayBuffer() });
      } catch {
        // sin persistencia
      }
    }
  }

  /** Guarda la foto reemplazando la que hubiera para la misma toma */
  private async ponerFoto(hash: string, foto: FotoGuardada): Promise<void> {
    const base = await this.abrir();
    const transaccion = base.transaction(FOTOS, 'readwrite');
    const almacen = transaccion.objectStore(FOTOS);
    const existentes = await promesa<FotoGuardada[]>(almacen.index('hash').getAll(hash));
    existentes.filter((f) => f.toma === foto.toma && f.id !== foto.id).forEach((f) => almacen.delete(f.id));
    almacen.put(foto);
    await terminada(transaccion);
  }

  async borrarFoto(id: string): Promise<void> {
    try {
      const base = await this.abrir();
      const transaccion = base.transaction(FOTOS, 'readwrite');
      transaccion.objectStore(FOTOS).delete(id);
      await terminada(transaccion);
    } catch {
      // sin persistencia
    }
  }

  async borrarFotos(hash: string): Promise<void> {
    try {
      const base = await this.abrir();
      const transaccion = base.transaction(FOTOS, 'readwrite');
      const almacen = transaccion.objectStore(FOTOS);
      const claves = await promesa(almacen.index('hash').getAllKeys(hash));
      claves.forEach((clave) => almacen.delete(clave));
      await terminada(transaccion);
    } catch {
      // sin persistencia
    }
  }

  /** Lo guardado para el link, o null si no hay nada (o es de otra versión del esquema). */
  async leer(hash: string): Promise<ProgresoGuardado | null> {
    try {
      const base = await this.abrir();
      const transaccion = base.transaction([INSPECCIONES, FOTOS], 'readonly');
      const inspeccion = await promesa<InspeccionGuardada | undefined>(transaccion.objectStore(INSPECCIONES).get(hash));
      if (!inspeccion || inspeccion.esquema !== ESQUEMA_DATOS) return null;
      const fotos = await promesa<FotoGuardada[]>(transaccion.objectStore(FOTOS).index('hash').getAll(hash));
      return {
        inspeccion,
        imagenes: fotos
          .filter((foto) => foto.esquema === ESQUEMA_DATOS)
          .map((foto) => ({
            id: foto.id,
            toma: foto.toma,
            archivo: new File([foto.contenido], foto.nombre, { type: foto.tipo }),
            deteccion: foto.deteccion,
            calidad: foto.calidad,
            fecha: foto.fecha,
            ubicacion: foto.ubicacion,
            ancho: foto.ancho,
            alto: foto.alto,
          })),
      };
    } catch {
      return null;
    }
  }

  /** Borra todo lo guardado para el link (después de enviarla, o si el link ya no sirve). */
  async borrar(hash: string): Promise<void> {
    await this.borrarFotos(hash);
    try {
      const base = await this.abrir();
      const transaccion = base.transaction(INSPECCIONES, 'readwrite');
      transaccion.objectStore(INSPECCIONES).delete(hash);
      await terminada(transaccion);
    } catch {
      // sin persistencia
    }
  }

  /** Borra las inspecciones que no se tocaron en los últimos días. */
  async purgarViejas(dias = DIAS_RETENCION): Promise<void> {
    try {
      const base = await this.abrir();
      const limite = new Date(Date.now() - dias * 24 * 60 * 60 * 1000).toISOString();
      const todas = await promesa<InspeccionGuardada[]>(base.transaction(INSPECCIONES, 'readonly').objectStore(INSPECCIONES).getAll());
      for (const inspeccion of todas.filter((i) => i.esquema !== ESQUEMA_DATOS || i.actualizado < limite)) {
        await this.borrar(inspeccion.hash);
      }
    } catch {
      // sin persistencia
    }
  }
}
