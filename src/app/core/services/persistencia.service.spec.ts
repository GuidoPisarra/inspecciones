import { TestBed } from '@angular/core/testing';
import { NOMBRE_BASE_DATOS, PersistenciaService } from './persistencia.service';
import { DATOS_ENLACE } from '../../testing/datos-enlace.fixture';
import { imagenDePrueba } from '../../testing/estado';

/** Usa una base de IndexedDB propia por test (la del navegador de Karma) */
describe('PersistenciaService', () => {
  let servicio: PersistenciaService;
  let nombre: string;

  beforeEach(() => {
    nombre = `prueba-${Math.random().toString(36).slice(2)}`;
    TestBed.configureTestingModule({ providers: [{ provide: NOMBRE_BASE_DATOS, useValue: nombre }] });
    servicio = TestBed.inject(PersistenciaService);
  });

  afterEach(() => indexedDB.deleteDatabase(nombre));

  it('sin nada guardado devuelve null', async () => {
    expect(await servicio.leer('abc')).toBeNull();
  });

  it('guarda y combina los datos de la inspección', async () => {
    await servicio.guardarInspeccion('abc', { datos: DATOS_ENLACE });
    await servicio.guardarInspeccion('abc', { respuestas: { '027': '45000' } });
    await servicio.guardarInspeccion('abc', { envioEnCurso: true });

    const guardado = await servicio.leer('abc');

    expect(guardado?.inspeccion.datos?.inspeccion).toBe('1234567');
    expect(guardado?.inspeccion.respuestas).toEqual({ '027': '45000' });
    expect(guardado?.inspeccion.envioEnCurso).toBeTrue();
    expect(guardado?.inspeccion.huboCorte).toBeFalse();
  });

  it('guarda las fotos como archivo, con sus datos, y una foto nueva reemplaza la de la misma toma', async () => {
    await servicio.guardarInspeccion('abc', {});
    await servicio.guardarFoto('abc', imagenDePrueba('frente', '1'));
    await servicio.guardarFoto('abc', imagenDePrueba('trasera', '2'));
    await servicio.guardarFoto('abc', imagenDePrueba('frente', '3'));

    const imagenes = (await servicio.leer('abc'))!.imagenes.sort((a, b) => a.id.localeCompare(b.id));

    expect(imagenes.map((i) => [i.id, i.toma])).toEqual([['2', 'trasera'], ['3', 'frente']]);
    expect(imagenes[1].archivo.type).toBe('image/jpeg');
    expect(imagenes[1].archivo.name).toBe('frente.jpg');
    expect(new Uint8Array(await imagenes[1].archivo.arrayBuffer())).toEqual(new Uint8Array([0xff, 0xd8, 0xff]));
    expect(imagenes[1].ubicacion?.precision).toBe(12);
  });

  it('cada link tiene lo suyo', async () => {
    await servicio.guardarInspeccion('abc', { respuestas: { '027': '1' } });
    await servicio.guardarInspeccion('xyz', { respuestas: { '027': '2' } });
    await servicio.guardarFoto('abc', imagenDePrueba('frente', '1'));

    expect((await servicio.leer('xyz'))?.inspeccion.respuestas).toEqual({ '027': '2' });
    expect((await servicio.leer('xyz'))?.imagenes).toEqual([]);
  });

  it('borrarFoto y borrar', async () => {
    await servicio.guardarInspeccion('abc', {});
    await servicio.guardarFoto('abc', imagenDePrueba('frente', '1'));
    await servicio.guardarFoto('abc', imagenDePrueba('trasera', '2'));

    await servicio.borrarFoto('1');
    expect((await servicio.leer('abc'))!.imagenes.map((i) => i.id)).toEqual(['2']);

    await servicio.borrar('abc');
    expect(await servicio.leer('abc')).toBeNull();
  });

  it('purgarViejas borra lo que no se tocó en los últimos días', async () => {
    await servicio.guardarInspeccion('abc', {});
    await servicio.guardarFoto('abc', imagenDePrueba('frente', '1'));

    await servicio.purgarViejas(1);
    expect(await servicio.leer('abc')).not.toBeNull();

    await servicio.purgarViejas(-1);
    expect(await servicio.leer('abc')).toBeNull();
  });
});
