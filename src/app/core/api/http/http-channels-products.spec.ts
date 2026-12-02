import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { APP_CONFIG, provideAppConfig } from '../../config/app-config';
import { HttpChannelsProductsApi } from './http-channels-products';

// Origen: specs/003-canales-productos/spec.md (FR-001, FR-003) · tasks.md (T008, T030)

const page = <T>(items: T[], total = items.length, number = 1) => ({
  success: true,
  data: { items, page: number, pageSize: 200, total },
  error: null,
  meta: {},
});
const AUDIT = { rowVersion: 1, updatedBy: 'system', updatedAt: '2026-11-28T02:19:48.754939+00:00', createdBy: 'system', createdAt: '2026-11-28T02:19:48.754939+00:00' };
const channel = (code: string, name: string, active = true) => ({ code, name, active, ...AUDIT });

describe('HttpChannelsProductsApi', () => {
  let http: HttpTestingController;
  let api: HttpChannelsProductsApi;
  let base: string;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), provideAppConfig(), provideHttpClient(), provideHttpClientTesting(), HttpChannelsProductsApi],
    });
    http = TestBed.inject(HttpTestingController);
    api = TestBed.inject(HttpChannelsProductsApi);
    base = TestBed.inject(APP_CONFIG).adminApiBaseUrl;
  });
  afterEach(() => http.verify());

  it('canales: desenvuelve, convierte active → enabled, conserva la auditoría y ordena el código como número', async () => {
    const result = firstValueFrom(api.channels());
    const req = http.expectOne((r) => r.url === `${base}/channels`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.get('pageSize')).toBe('200');
    req.flush(page([channel('10', 'Móvil'), channel('2', 'Web', false), channel('1', 'Solicitudes Web')]));
    const rows = await result;
    expect(rows.map((c) => c.code)).toEqual(['1', '2', '10']);
    expect(rows[0]).toEqual({ code: '1', name: 'Solicitudes Web', enabled: true, ...AUDIT });
    expect(rows[1].enabled).toBe(false);
  });

  it('productos: la misma forma desde /products', async () => {
    const result = firstValueFrom(api.products());
    http.expectOne((r) => r.url === `${base}/products`).flush(page([channel('1', 'Auto Plan')]));
    expect(await result).toEqual([{ code: '1', name: 'Auto Plan', enabled: true, ...AUDIT }]);
  });

  it('combinaciones: channelCode/productCode → channel/product, ordenadas por canal y luego producto', async () => {
    const combo = (c: string, p: string, active = true) => ({ channelCode: c, productCode: p, active, ...AUDIT });
    const result = firstValueFrom(api.channelProducts());
    http.expectOne((r) => r.url === `${base}/channel-products`).flush(page([combo('2', '1'), combo('1', '3', false), combo('1', '1')]));
    const rows = await result;
    expect(rows.map((r) => `${r.channel}/${r.product}`)).toEqual(['1/1', '1/3', '2/1']);
    expect(rows[1]).toMatchObject({ channel: '1', product: '3', enabled: false, rowVersion: 1 });
  });

  it('varias páginas: sigue pidiendo page=2 hasta reunir el total', async () => {
    const result = firstValueFrom(api.channels());
    http.expectOne((r) => r.url === `${base}/channels` && r.params.get('page') === '1').flush(page([channel('1', 'A'), channel('2', 'B')], 3, 1));
    http.expectOne((r) => r.url === `${base}/channels` && r.params.get('page') === '2').flush(page([channel('3', 'C')], 3, 2));
    expect((await result).map((c) => c.code)).toEqual(['1', '2', '3']);
  });

  it('lista vacía: sin elementos y una sola petición', async () => {
    const result = firstValueFrom(api.channels());
    http.expectOne((r) => r.url === `${base}/channels`).flush(page([]));
    expect(await result).toEqual([]);
  });

  it('un error del servicio llega a quien lo pidió', async () => {
    const result = firstValueFrom(api.products());
    http.expectOne((r) => r.url === `${base}/products`).flush(null, { status: 500, statusText: 'Error' });
    await expect(result).rejects.toMatchObject({ status: 500 });
  });

  describe('versionCounts (columna «Versiones», T030)', () => {
    const combo = (channel: string, product: string) => ({ channel, product, enabled: true, rowVersion: 1, updatedBy: 's', updatedAt: '', createdBy: 's', createdAt: '' });
    const flows = (channel: string, product: string, versions: number) => ({
      success: true,
      data: { channel, product, versions: Array.from({ length: versions }, (_, i) => ({ version: i + 1, status: 'PUBLISHED', sealed: true })) },
      error: null,
      meta: {},
    });

    it('una llamada por combinación y suma las versiones por canal y por producto', async () => {
      const result = firstValueFrom(api.versionCounts([combo('1', '1'), combo('1', '2'), combo('2', '1')]));
      http.expectOne(`${base}/flows/1/1`).flush(flows('1', '1', 2));
      http.expectOne(`${base}/flows/1/2`).flush(flows('1', '2', 5));
      http.expectOne(`${base}/flows/2/1`).flush(flows('2', '1', 1));
      expect(await result).toEqual({ channels: { '1': 7, '2': 1 }, products: { '1': 3, '2': 5 } });
    });

    it('cuenta todas las versiones sin importar su estado (borrador, publicada, retirada)', async () => {
      const result = firstValueFrom(api.versionCounts([combo('1', '1')]));
      http.expectOne(`${base}/flows/1/1`).flush({
        success: true,
        data: { channel: '1', product: '1', versions: [{ version: 1, status: 'RETIRED' }, { version: 2, status: 'PUBLISHED' }, { version: 3, status: 'DRAFT' }] },
        error: null,
        meta: {},
      });
      expect((await result)!.channels['1']).toBe(3);
    });

    it('sin combinaciones no llama al servicio: los conteos quedan vacíos (cada código tiene 0)', async () => {
      expect(await firstValueFrom(api.versionCounts([]))).toEqual({ channels: {}, products: {} });
    });

    it('si cualquier llamada falla (por ejemplo 403 sin permiso de Flujos) devuelve null, no un error', async () => {
      const result = firstValueFrom(api.versionCounts([combo('1', '1'), combo('1', '2')]));
      http.expectOne(`${base}/flows/1/1`).flush(flows('1', '1', 2));
      http.expectOne(`${base}/flows/1/2`).flush(null, { status: 403, statusText: 'Forbidden' });
      expect(await result).toBeNull();
    });
  });
});
