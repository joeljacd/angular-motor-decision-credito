import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { APP_CONFIG, provideAppConfig } from '../../config/app-config';
import { HttpActionsApi } from './http-actions';

// Origen: specs/004-acciones/spec.md (FR-001, FR-008) · tasks.md (T005)

const page = <T>(items: T[], total = items.length, number = 1) => ({ success: true, data: { items, page: number, pageSize: 200, total }, error: null, meta: {} });
const AUDIT = { rowVersion: 1, updatedBy: 'dba', updatedAt: '2026-12-01T10:00:00+00:00', createdBy: 'dba', createdAt: '2026-12-01T10:00:00+00:00' };
const wire = (code: string, name: string, severity: number, color: string, stopsEvaluation = false, active = true) => ({ code, name, severity, color, stopsEvaluation, active, ...AUDIT });
const usage = (policyCode: string) => ({ policyCode, result: 'PASS', channelCode: '1', productCode: '1', flowVersion: 3, flowStatus: 'PUBLISHED' });

describe('HttpActionsApi', () => {
  let http: HttpTestingController;
  let api: HttpActionsApi;
  let base: string;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), provideAppConfig(), provideHttpClient(), provideHttpClientTesting(), HttpActionsApi],
    });
    http = TestBed.inject(HttpTestingController);
    api = TestBed.inject(HttpActionsApi);
    base = TestBed.inject(APP_CONFIG).adminApiBaseUrl;
  });
  afterEach(() => http.verify());

  describe('actions', () => {
    it('lee /actions, pasa VERDE → green y stopsEvaluation → stops, conserva la auditoría y ordena por severidad', async () => {
      const result = firstValueFrom(api.actions());
      const req = http.expectOne((r) => r.url === `${base}/actions`);
      expect(req.request.method).toBe('GET');
      expect(req.request.params.get('page')).toBe('1');
      expect(req.request.params.get('pageSize')).toBe('200');
      req.flush(page([wire('R', 'RECHAZO TOTAL', 40, 'ROJO', true), wire('C', 'COBIS', 10, 'VERDE'), wire('M', 'REVISIÓN MANUAL', 50, 'GRIS', false, false)]));
      const rows = await result;
      expect(rows.map((a) => a.code)).toEqual(['C', 'R', 'M']);
      expect(rows[0]).toEqual({ code: 'C', name: 'COBIS', severity: 10, color: 'green', stops: false, active: true, ...AUDIT });
      expect(rows[1]).toMatchObject({ color: 'red', stops: true });
      expect(rows[2]).toMatchObject({ color: 'gray', active: false });
    });

    it('AMARILLO se lee como yellow y un color desconocido se pinta gris', async () => {
      const result = firstValueFrom(api.actions());
      http.expectOne((r) => r.url === `${base}/actions`).flush(page([wire('E', 'ECA', 20, 'AMARILLO'), wire('X', 'Nueva', 60, 'AZUL')]));
      expect((await result).map((a) => a.color)).toEqual(['yellow', 'gray']);
    });

    it('trae todas las páginas', async () => {
      const result = firstValueFrom(api.actions());
      http.expectOne((r) => r.params.get('page') === '1').flush(page([wire('C', 'COBIS', 10, 'VERDE')], 2, 1));
      http.expectOne((r) => r.params.get('page') === '2').flush(page([wire('E', 'ECA', 20, 'AMARILLO')], 2, 2));
      expect((await result).map((a) => a.code)).toEqual(['C', 'E']);
    });

    it('una respuesta que no se puede interpretar llega como error, no como excepción que rompa el portal', async () => {
      const result = firstValueFrom(api.actions());
      http.expectOne((r) => r.url === `${base}/actions`).flush({ success: true, data: null });
      await expect(result).rejects.toBeInstanceOf(Error);
    });

    it('los errores 401 y 403 llegan tal cual, sin aviso propio (los muestran los avisos generales del portal)', async () => {
      for (const status of [401, 403]) {
        const result = firstValueFrom(api.actions());
        http.expectOne((r) => r.url === `${base}/actions`).flush({ success: false, data: null, error: { code: 'BA-PLT-2000' } }, { status, statusText: 'x' });
        await expect(result).rejects.toMatchObject({ status });
      }
    });
  });

  describe('usage', () => {
    it('lee /actions/{code}/usage con el código codificado y todas las páginas', async () => {
      const result = firstValueFrom(api.usage('A B'));
      http.expectOne((r) => r.url === `${base}/actions/A%20B/usage` && r.params.get('page') === '1').flush(page([usage('PA-001A')], 2, 1));
      http.expectOne((r) => r.url === `${base}/actions/A%20B/usage` && r.params.get('page') === '2').flush(page([usage('PA-002')], 2, 2));
      expect((await result).map((u) => u.policyCode)).toEqual(['PA-001A', 'PA-002']);
    });

    it('conserva resultado, canal, producto, versión y estado', async () => {
      const result = firstValueFrom(api.usage('R'));
      http.expectOne((r) => r.url === `${base}/actions/R/usage`).flush(page([usage('PA-001A')]));
      expect((await result)[0]).toEqual({ policyCode: 'PA-001A', result: 'PASS', channelCode: '1', productCode: '1', flowVersion: 3, flowStatus: 'PUBLISHED' });
    });

    it('sin uso devuelve una lista vacía', async () => {
      const result = firstValueFrom(api.usage('C'));
      http.expectOne((r) => r.url === `${base}/actions/C/usage`).flush(page([]));
      expect(await result).toEqual([]);
    });

    it('una acción que no existe (404) llega como error', async () => {
      const result = firstValueFrom(api.usage('ZZ'));
      http.expectOne((r) => r.url === `${base}/actions/ZZ/usage`).flush({ success: false, data: null, error: { code: 'BA-CRE-4040' } }, { status: 404, statusText: 'Not Found' });
      await expect(result).rejects.toMatchObject({ status: 404 });
    });
  });
});
