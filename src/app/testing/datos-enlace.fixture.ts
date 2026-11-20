import { DatosEnlace, EtapaBackend } from '../core/models/inspeccion';

function etapa(posicion: number, titulo: string, descripcion: string, imagen: string | null, capturaFoto: string, boton: string): EtapaBackend {
  return {
    rama: '4',
    titulo,
    descripcion,
    html: "<div class='contenedor-pagina'></div>",
    imagen,
    capturaFoto,
    boton,
    posicion: String(posicion),
    claseCss: capturaFoto === '1' ? 'imagen-otros' : null,
  };
}

/** Etapas de la rama 4 según el export de LPS_Inspecciones_datos (2026-11-19). */
export const ETAPAS_RAMA_4: EtapaBackend[] = [
  etapa(1, 'Datos del vehículo', 'Responda las preguntas que se muestran a continuación.', null, '0', ''),
  etapa(2, 'Lateral Izquierdo', 'Foto del lateral izquierdo.', '/images/delantera-izq.png', '1', 'captureButtonLateralIzquierdo'),
  etapa(3, 'Lateral derecho', 'Foto del lateral derecho.', '/images/delantera-der.png', '1', 'captureButtonLateralDerecho'),
  etapa(4, 'Trasera', 'Foto trasera.', '/images/dorso.png', '1', 'captureButtonTrasera'),
  etapa(5, 'Frente', 'Foto del frente.', '/images/frente-auto.png', '1', 'captureButtonFrente'),
  etapa(6, 'Parabrisas interior', 'Foto del parabrisas interior.', '/images/parabrisa-dentro-vehiculo.png', '1', 'captureButtonParabrisasDentro'),
  etapa(7, 'Enviar', 'Enviar.', null, '0', ''),
];

export const DATOS_ENLACE: DatosEnlace = {
  informacion: ETAPAS_RAMA_4,
  preguntas: [
    { idPregunta: '027', descripcion: 'KILOMETRAJE', respuesta: [] },
    { idPregunta: '006', descripcion: 'OBLEA TECNICA-POSEE VTV', respuesta: { SI: 'SI', NO: 'NO' } },
    { idPregunta: 'CartaDanio', descripcion: 'CARTA DE DAÑO', respuesta: [] },
  ],
  inspeccion: '1234567',
  rama: '4',
};
