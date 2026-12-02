import { HttpErrorResponse } from '@angular/common/http';
import { ALREADY_ENROLLED, errorMessageKey, MockApiError, PENDING_REQUEST, readApiError } from './api-error';
import { ES } from '../i18n/es';
import { EN } from '../i18n/en';

// Origen: specs/003-canales-productos/spec.md (FR-012) · tasks.md (T013)

const http = (status: number, code?: string, details: { field: string }[] = []) =>
  new HttpErrorResponse({ status, error: code ? { success: false, data: null, error: { code, details } } : null });

describe('api-error', () => {
  describe('readApiError', () => {
    it('lee estado, código y campos de la envoltura del motor', () => {
      expect(readApiError(http(400, 'BA-CRE-1201', [{ field: 'entityKey' }, { field: 'name' }]))).toEqual({
        status: 400,
        code: 'BA-CRE-1201',
        fields: ['entityKey', 'name'],
      });
    });

    it('lee el error de un simulador (MockApiError) igual que el real', () => {
      expect(readApiError(new MockApiError(409, 'x', 'BA-CRE-3512'))).toEqual({ status: 409, code: 'BA-CRE-3512', fields: [] });
    });

    it('un error sin cuerpo o desconocido no tiene código', () => {
      expect(readApiError(http(500))).toEqual({ status: 500, code: null, fields: [] });
      expect(readApiError(new Error('boom'))).toEqual({ status: 0, code: null, fields: [] });
    });
  });

  describe('errorMessageKey', () => {
    const key = (status: number, code?: string) => errorMessageKey(readApiError(http(status, code)));

    it('«ya hay una solicitud pendiente» (BA-CRE-3512) tiene su texto, antes del conflicto genérico; BA-CRE-3511 (el elemento cambió) sigue con el texto de conflicto', () => {
      expect(PENDING_REQUEST).toBe('BA-CRE-3512');
      expect(key(409, PENDING_REQUEST)).toBe('cp.error.pending');
      expect(key(409, 'BA-CRE-3511')).toBe('sec.error.conflict');
      expect(key(409)).toBe('sec.error.conflict');
    });

    it('lo que ya se traducía no cambia (BA-SEC, validación, llave de firma, genérico)', () => {
      expect(key(409, ALREADY_ENROLLED)).toBe('sec.error.BA-SEC-ALREADY-ENROLLED');
      expect(key(422, 'BA-SEC-DUPLICATE')).toBe('sec.error.BA-SEC-DUPLICATE');
      expect(key(400, 'BA-CRE-1201')).toBe('sec.error.validation');
      expect(key(503, 'BA-CRE-5002')).toBe('sec.error.keyUnavailable');
      expect(key(500)).toBe('sec.error.generic');
    });

    it('la clave nueva existe en español y en inglés', () => {
      for (const k of ['cp.error.pending'] as const) {
        expect(ES[k]).toBeTruthy();
        expect(EN[k]).toBeTruthy();
      }
    });
  });
});
