import { armarPregunta } from './inspeccion';

describe('armarPregunta', () => {
  it('kilometraje: campo numérico con texto propio', () => {
    const pregunta = armarPregunta({ idPregunta: '027', descripcion: 'KILOMETRAJE', respuesta: [] });

    expect(pregunta.tipo).toBe('numero');
    expect(pregunta.etiqueta).toBe('Kilometraje');
    expect(pregunta.descripcion).toBe('KILOMETRAJE');
  });

  it('VTV: opciones con el texto como valor (igual que el frontend viejo)', () => {
    const pregunta = armarPregunta({ idPregunta: '006', descripcion: 'OBLEA TECNICA-POSEE VTV', respuesta: { SI: 'SI', NO: 'NO' } });

    expect(pregunta.tipo).toBe('opciones');
    expect(pregunta.opciones).toEqual([{ valor: 'SI', etiqueta: 'SI' }, { valor: 'NO', etiqueta: 'NO' }]);
  });

  it('carta de daño: texto largo con máximo de caracteres', () => {
    const pregunta = armarPregunta({ idPregunta: 'CartaDanio', descripcion: 'CARTA DE DAÑO', respuesta: [] });

    expect(pregunta.tipo).toBe('texto-largo');
    expect(pregunta.maxLength).toBe(250);
  });

  it('una pregunta desconocida usa su descripción y el tipo según las respuestas', () => {
    const libre = armarPregunta({ idPregunta: '002', descripcion: 'CUBIERTAS-MEDIDAS', respuesta: [] });
    const opciones = armarPregunta({ idPregunta: '029', descripcion: 'COLOR', respuesta: { 1: 'ROJO', 2: 'AZUL' } });

    expect(libre.tipo).toBe('texto');
    expect(libre.etiqueta).toBe('Cubiertas-medidas');
    expect(opciones.tipo).toBe('opciones');
    expect(opciones.opciones.map((o) => o.valor)).toEqual(['ROJO', 'AZUL']);
  });
});
