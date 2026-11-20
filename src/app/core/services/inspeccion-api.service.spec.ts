import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { ESPERA_REINTENTO_MS } from '../utils/reintentos';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { armarFormData, EnvioInspeccion, EventoEnvio, InspeccionApiService } from './inspeccion-api.service';
import { armarPregunta, CodigoEnlace } from '../models/inspeccion';
import { armarTomas } from '../../features/components/camera-capture/models/tomas';
import { ImagenVehiculo } from '../../features/components/camera-capture/models/ImagenVehiculo';
import { DATOS_ENLACE } from '../../testing/datos-enlace.fixture';
import { ErrorEnvio } from '../utils/errores';
import { environment } from '../../../environments/environment';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

function imagen(toma: string, conUbicacion = true): ImagenVehiculo {
  return {
    id: `img-${toma}`,
    toma,
    archivo: new File([JPEG], `${toma}.jpg`, { type: 'image/jpeg' }),
    url: 'blob:x',
    deteccion: null,
    calidad: { brillo: 120, nitidez: 200, oscura: false, borrosa: false },
    fecha: '2026-11-19T15:00:00.000Z',
    ubicacion: conUbicacion ? { latitud: -34.6, longitud: -58.4, precision: 10 } : null,
    ancho: 1600,
    alto: 900,
  };
}

function envioDePrueba(): EnvioInspeccion {
  const [lateral, frente] = armarTomas(DATOS_ENLACE.informacion);
  return {
    inspeccion: '1234567',
    rama: '4',
    preguntas: DATOS_ENLACE.preguntas.map(armarPregunta),
    respuestas: { '027': '45000', '006': 'SI', CartaDanio: 'Sin daños' },
    fotos: [
      { toma: lateral, imagen: imagen(lateral.id) },
      { toma: frente, imagen: imagen(frente.id, false) },
    ],
  };
}

describe('armarFormData', () => {
  it('arma el multipart con el contrato de /api/grabar_inspeccion', async () => {
    const formData = await armarFormData(envioDePrueba());

    expect(formData.get('rama')).toBe('4');
    expect(formData.get('inspeccion')).toBe('1234567');
    expect(formData.get('carga_imagenes')).toBe('true');
    expect(formData.get('imagenes[0][id]')).toBe('captureButtonLateralIzquierdo');
    expect(formData.get('imagenes[0][descripcion]')).toBe('Lateral Izquierdo');
    expect(formData.get('imagenes[0][latitud]')).toBe('-34.6');
    expect(formData.get('imagenes[1][latitud]')).toBe('');
    expect(formData.get('preguntas[0][id]')).toBe('027');
    expect(formData.get('preguntas[0][descripcion]')).toBe('KILOMETRAJE');
    expect(formData.get('preguntas[0][respuesta]')).toBe('45000');
    expect(formData.get('preguntas[1][respuesta]')).toBe('SI');
    expect(formData.get('preguntas[2][id]')).toBe('CartaDanio');
    expect(formData.has('preguntas[0][observaciones]')).toBeFalse();
  });

  it('cada archivo contiene el dataURL en texto, no el JPEG binario', async () => {
    const formData = await armarFormData(envioDePrueba());
    const archivo = formData.get('imagenes[0][file]') as File;

    expect(archivo.name).toBe('captureButtonLateralIzquierdo.jpg');
    expect(archivo.type).toBe('image/jpeg');
    expect(await archivo.text()).toMatch(/^data:image\/jpeg;base64,\/9j\//);
  });
});

describe('InspeccionApiService', () => {
  let servicio: InspeccionApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: ESPERA_REINTENTO_MS, useValue: 10 }],
    });
    servicio = TestBed.inject(InspeccionApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('solicitarDatos manda el hash como JSON y devuelve los datos', () => {
    let datos: unknown;
    servicio.solicitarDatos('abc+/=').subscribe((d) => (datos = d));

    const pedido = http.expectOne(`${environment.baseURL}/solicitar_datos`);
    expect(pedido.request.method).toBe('POST');
    expect(pedido.request.body).toEqual({ id: 'abc+/=', telefono: '' });
    pedido.flush({ errores: [], datos: DATOS_ENLACE });

    expect(datos).toEqual(DATOS_ENLACE);
  });

  it('solicitarDatos reintenta con espera creciente ante cortes y errores del servidor', fakeAsync(() => {
    let datos: unknown;
    servicio.solicitarDatos('abc').subscribe((d) => (datos = d));
    const url = `${environment.baseURL}/solicitar_datos`;

    http.expectOne(url).error(new ProgressEvent('error'), { status: 0 });
    tick(9);
    http.expectNone(url);
    tick(1);
    http.expectOne(url).flush('<html></html>', { status: 500, statusText: 'Error' });
    tick(20);
    http.expectOne(url).flush({ errores: [], datos: DATOS_ENLACE });

    expect(datos).toEqual(DATOS_ENLACE);
  }));

  it('solicitarDatos se rinde después de 3 reintentos', fakeAsync(() => {
    let codigo: CodigoEnlace | undefined;
    servicio.solicitarDatos('abc').subscribe({ error: (c) => (codigo = c) });
    const url = `${environment.baseURL}/solicitar_datos`;

    [0, 10, 20, 40].forEach((espera) => {
      tick(espera);
      http.expectOne(url).error(new ProgressEvent('error'), { status: 0 });
    });

    expect(codigo).toBe('SIN_CONEXION');
  }));

  it('solicitarDatos no reintenta un link rechazado', () => {
    servicio.solicitarDatos('abc').subscribe({ error: () => undefined });

    http.expectOne(`${environment.baseURL}/solicitar_datos`)
      .flush({ errores: [], datos: { codigo: 'LINK_VENCIDO' } }, { status: 410, statusText: 'Gone' });
    http.expectNone(`${environment.baseURL}/solicitar_datos`);
  });

  it('solicitarDatos convierte el rechazo del backend en un código', () => {
    let codigo: CodigoEnlace | undefined;
    servicio.solicitarDatos('abc').subscribe({ error: (c) => (codigo = c) });

    http.expectOne(`${environment.baseURL}/solicitar_datos`)
      .flush({ errores: ['El enlace ya fue utilizado.'], datos: { codigo: 'LINK_USADO' } }, { status: 410, statusText: 'Gone' });

    expect(codigo).toBe('LINK_USADO');
  });

  it('grabarInspeccion termina en "enviada" cuando el backend responde ok', async () => {
    const eventos: EventoEnvio[] = [];
    const termino = new Promise<void>((resolve) =>
      servicio.grabarInspeccion(envioDePrueba()).subscribe({ next: (e) => eventos.push(e), complete: resolve })
    );

    // El FormData se arma de forma asincrónica (lectura de las fotos)
    await new Promise((resolve) => setTimeout(resolve, 50));
    const pedido = http.expectOne(`${environment.baseURL}/api/grabar_inspeccion`);
    expect(pedido.request.body instanceof FormData).toBeTrue();
    pedido.flush(JSON.stringify({ errores: [], datos: { ok: 'ok' } }));
    await termino;

    expect(eventos[eventos.length - 1]).toEqual({ tipo: 'enviada' });
  });

  it('grabarInspeccion informa el link vencido', async () => {
    let error: ErrorEnvio | undefined;
    const termino = new Promise<void>((resolve) =>
      servicio.grabarInspeccion(envioDePrueba()).subscribe({ error: (e) => { error = e; resolve(); } })
    );

    await new Promise((resolve) => setTimeout(resolve, 50));
    http.expectOne(`${environment.baseURL}/api/grabar_inspeccion`)
      .flush(JSON.stringify({ errores: ['El enlace ha caducado.', 'ID error: 6740f'], datos: [] }), { status: 500, statusText: 'Error' });
    await termino;

    expect(error).toEqual({ codigo: 'LINK_VENCIDO', idError: '6740f' });
  });

  describe('recepción foto por foto', () => {
    it('subirFoto manda el JPEG binario con el id de la foto y los datos de captura', async () => {
      const [, frente] = armarTomas(DATOS_ENLACE.informacion);
      const foto = imagen(frente.id);
      let termino = false;
      servicio.subirFoto('abc+/=', foto).subscribe({ complete: () => (termino = true) });

      const pedido = http.expectOne(`${environment.baseURL}/recepcion/foto`);
      const cuerpo = pedido.request.body as FormData;
      expect(cuerpo.get('id')).toBe('abc+/=');
      expect(cuerpo.get('toma')).toBe(frente.id);
      expect(cuerpo.get('foto_id')).toBe(foto.id);
      expect(cuerpo.get('latitud')).toBe('-34.6');
      expect(cuerpo.get('precision')).toBe('10');
      expect(JSON.parse(cuerpo.get('metadatos') as string).calidad.brillo).toBe(120);
      const archivo = cuerpo.get('archivo') as File;
      expect(archivo.type).toBe('image/jpeg');
      expect(new Uint8Array(await archivo.arrayBuffer())).toEqual(JPEG);
      pedido.flush({ errores: [], datos: { toma: frente.id, foto_id: foto.id, estado: 'PENDIENTE', duplicada: false } });

      expect(termino).toBeTrue();
    });

    it('subirFoto reintenta ante un corte', fakeAsync(() => {
      let termino = false;
      servicio.subirFoto('abc', imagen('captureButtonFrente')).subscribe({ complete: () => (termino = true) });
      const url = `${environment.baseURL}/recepcion/foto`;

      http.expectOne(url).error(new ProgressEvent('error'), { status: 0 });
      tick(10);
      http.expectOne(url).flush({ errores: [], datos: {} });

      expect(termino).toBeTrue();
    }));

    it('subirFoto informa una foto rechazada sin reintentar', () => {
      let error: ErrorEnvio | undefined;
      servicio.subirFoto('abc', imagen('captureButtonFrente')).subscribe({ error: (e) => (error = e) });

      http.expectOne(`${environment.baseURL}/recepcion/foto`)
        .flush({ errores: ['El archivo no es una foto JPEG, PNG o WebP.'], datos: { codigo: 'FOTO_INVALIDA' } }, { status: 400, statusText: 'Bad Request' });

      expect(error).toEqual({ codigo: 'FOTO_RECHAZADA', idError: null });
      http.expectNone(`${environment.baseURL}/recepcion/foto`);
    });

    it('confirmar manda solo id y respuestas (la descripción la pone el servidor)', () => {
      const preguntas = DATOS_ENLACE.preguntas.map(armarPregunta);
      servicio.confirmar('abc', preguntas, { '027': '45000', '006': 'NO', CartaDanio: 'Sin daños' }).subscribe();

      const pedido = http.expectOne(`${environment.baseURL}/recepcion/confirmar`);
      expect(pedido.request.body).toEqual({
        id: 'abc',
        preguntas: [{ id: '027', respuesta: '45000' }, { id: '006', respuesta: 'NO' }, { id: 'CartaDanio', respuesta: 'Sin daños' }],
      });
      pedido.flush({ errores: [], datos: { estado: 'RECIBIDA', ya_confirmada: false } });
    });

    it('confirmar con el link vencido', () => {
      let error: ErrorEnvio | undefined;
      servicio.confirmar('abc', [], {}).subscribe({ error: (e) => (error = e) });

      http.expectOne(`${environment.baseURL}/recepcion/confirmar`)
        .flush({ errores: ['El enlace ha caducado.'], datos: { codigo: 'LINK_VENCIDO' } }, { status: 410, statusText: 'Gone' });

      expect(error?.codigo).toBe('LINK_VENCIDO');
    });
  });
});
