import { initialState, reducer } from './imagen-vehiculo.reducer';
import { ImagenVehiculoActions } from '../actions/imagen-vehiculo.actions';
import { InspeccionActions } from '../../../../../core/store/inspeccion/inspeccion.actions';
import { ImagenVehiculo } from '../../models/ImagenVehiculo';

function imagen(id: string, toma: string): ImagenVehiculo {
  return {
    id, toma, archivo: new File([], 'x.jpg'), url: 'blob:x', deteccion: null,
    calidad: { brillo: 0, nitidez: 0, oscura: false, borrosa: false },
    fecha: '', ubicacion: null, ancho: 0, alto: 0,
  };
}

describe('imagenVehiculo reducer', () => {
  it('una foto nueva de la misma toma reemplaza a la anterior', () => {
    let estado = reducer(initialState, ImagenVehiculoActions.agregarImagen({ imagen: imagen('1', 'frente') }));
    estado = reducer(estado, ImagenVehiculoActions.agregarImagen({ imagen: imagen('2', 'trasera') }));
    estado = reducer(estado, ImagenVehiculoActions.agregarImagen({ imagen: imagen('3', 'frente') }));

    expect(estado.imagenes.map((i) => i.id)).toEqual(['2', '3']);
  });

  it('eliminarImagen saca solo esa foto', () => {
    let estado = reducer(initialState, ImagenVehiculoActions.agregarImagen({ imagen: imagen('1', 'frente') }));
    estado = reducer(estado, ImagenVehiculoActions.agregarImagen({ imagen: imagen('2', 'trasera') }));
    estado = reducer(estado, ImagenVehiculoActions.eliminarImagen({ id: '1' }));

    expect(estado.imagenes.map((i) => i.id)).toEqual(['2']);
  });

  it('abrir un link empieza sin fotos', () => {
    const estado = reducer(
      reducer(initialState, ImagenVehiculoActions.agregarImagen({ imagen: imagen('1', 'frente') })),
      InspeccionActions.cargarEnlace({ hash: 'abc' })
    );

    expect(estado.imagenes).toEqual([]);
  });

  it('sigue el estado de subida de cada foto', () => {
    let estado = reducer(initialState, ImagenVehiculoActions.agregarImagen({ imagen: imagen('1', 'frente') }));
    expect(estado.subidas['1']).toBe('pendiente');

    estado = reducer(estado, ImagenVehiculoActions.subirImagen({ id: '1' }));
    expect(estado.subidas['1']).toBe('subiendo');

    estado = reducer(estado, ImagenVehiculoActions.subirImagenFailure({ id: '1', error: { codigo: 'SIN_CONEXION', idError: null } }));
    expect(estado.subidas['1']).toBe('error');

    estado = reducer(estado, ImagenVehiculoActions.subirImagenSuccess({ id: '1' }));
    expect(estado.subidas['1']).toBe('subida');
  });

  it('ignora el resultado de la subida de una foto que ya se reemplazó', () => {
    let estado = reducer(initialState, ImagenVehiculoActions.agregarImagen({ imagen: imagen('1', 'frente') }));
    estado = reducer(estado, ImagenVehiculoActions.agregarImagen({ imagen: imagen('2', 'frente') }));

    estado = reducer(estado, ImagenVehiculoActions.subirImagenSuccess({ id: '1' }));

    expect(estado.subidas['1']).toBe('pendiente');
  });
});
