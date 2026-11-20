import { HttpErrorResponse } from '@angular/common/http';
import { codigoErrorEnlace, errorDeEnvio, leerRespuestaBackend } from './errores';

function errorHttp(status: number, error: unknown): HttpErrorResponse {
  return new HttpErrorResponse({ status, error });
}

describe('errores', () => {
  describe('leerRespuestaBackend', () => {
    it('lee un objeto ya parseado', () => {
      expect(leerRespuestaBackend({ errores: [], datos: { ok: 'ok' } })?.datos).toEqual({ ok: 'ok' });
    });

    it('tolera texto delante del JSON (echo de errores de cURL)', () => {
      const cuerpo = 'Error en la solicitud cURL: timeout{"errores":[],"datos":{"ok":"ok"}}';
      expect(leerRespuestaBackend(cuerpo)?.errores).toEqual([]);
    });

    it('devuelve null con HTML', () => {
      expect(leerRespuestaBackend('<html><body>Error</body></html>')).toBeNull();
    });
  });

  describe('codigoErrorEnlace', () => {
    it('sin conexión', () => {
      expect(codigoErrorEnlace(errorHttp(0, null))).toBe('SIN_CONEXION');
    });

    it('usa el código que manda el backend', () => {
      expect(codigoErrorEnlace(errorHttp(410, { errores: ['El enlace ya fue utilizado.'], datos: { codigo: 'LINK_USADO' } })))
        .toBe('LINK_USADO');
      expect(codigoErrorEnlace(errorHttp(410, { errores: [], datos: { codigo: 'LINK_VENCIDO' } }))).toBe('LINK_VENCIDO');
    });

    it('404 sin código es link inválido y un 500 en HTML es error', () => {
      expect(codigoErrorEnlace(errorHttp(404, '<html></html>'))).toBe('LINK_INVALIDO');
      expect(codigoErrorEnlace(errorHttp(500, '<html></html>'))).toBe('ERROR');
    });
  });

  describe('errorDeEnvio', () => {
    it('link vencido', () => {
      const cuerpo = JSON.stringify({ errores: ['El enlace ha caducado.', 'ID error: abc123'], datos: [] });
      expect(errorDeEnvio(errorHttp(500, cuerpo))).toEqual({ codigo: 'LINK_VENCIDO', idError: 'abc123' });
    });

    it('link no encontrado (ya usado)', () => {
      const cuerpo = JSON.stringify({ errores: ['No se encontró enlace para la inspección: 1 rama: 4', 'ID error: x'], datos: [] });
      expect(errorDeEnvio(errorHttp(500, cuerpo)).codigo).toBe('LINK_NO_ENCONTRADO');
    });

    it('sin conexión y error genérico', () => {
      expect(errorDeEnvio(errorHttp(0, null)).codigo).toBe('SIN_CONEXION');
      expect(errorDeEnvio(errorHttp(500, '<html></html>'))).toEqual({ codigo: 'ERROR', idError: null });
    });

    it('códigos de los endpoints de recepción', () => {
      const conCodigo = (codigo: string, status: number) => errorDeEnvio(errorHttp(status, { errores: ['x'], datos: { codigo } })).codigo;

      expect(conCodigo('LINK_VENCIDO', 410)).toBe('LINK_VENCIDO');
      expect(conCodigo('LINK_USADO', 410)).toBe('LINK_NO_ENCONTRADO');
      expect(conCodigo('YA_CONFIRMADA', 409)).toBe('LINK_NO_ENCONTRADO');
      expect(conCodigo('FOTO_INVALIDA', 400)).toBe('FOTO_RECHAZADA');
      expect(conCodigo('TOMA_INVALIDA', 400)).toBe('FOTO_RECHAZADA');
      expect(conCodigo('FOTOS_FALTANTES', 409)).toBe('ERROR');
    });
  });
});
