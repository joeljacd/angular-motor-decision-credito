import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { provideTestApp } from '../../../testing';
import { ChangeRequestsApi } from '../change-requests.api';
import { ChannelsProductsApi } from '../channels-products.api';

// Origen: specs/003-canales-productos/spec.md (FR-001, FR-004, FR-006, FR-010) · tasks.md (T010, T030)

describe('simulador de canales, productos y solicitudes', () => {
  let channelsProducts: ChannelsProductsApi;
  let requests: ChangeRequestsApi;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestApp() });
    channelsProducts = TestBed.inject(ChannelsProductsApi);
    requests = TestBed.inject(ChangeRequestsApi);
  });

  it('canales y productos con auditoría, habilitados y deshabilitados', async () => {
    const [channels, products] = await Promise.all([firstValueFrom(channelsProducts.channels()), firstValueFrom(channelsProducts.products())]);
    expect(channels.length).toBeGreaterThanOrEqual(3);
    expect(products.length).toBeGreaterThanOrEqual(3);
    expect(channels.some((c) => !c.enabled)).toBe(true);
    expect(products.some((p) => !p.enabled)).toBe(true);
    expect(channels[0]).toMatchObject({ code: '1', name: 'Solicitudes Web', enabled: true, rowVersion: 1, updatedBy: 'system' });
    expect(Object.keys(channels[0])).not.toContain('versions');
  });

  it('combinaciones con los tres estados: habilitada, existente deshabilitada y la que nunca existió', async () => {
    const combos = await firstValueFrom(channelsProducts.channelProducts());
    const find = (channel: string, product: string) => combos.find((c) => c.channel === channel && c.product === product);
    expect(find('1', '1')).toMatchObject({ enabled: true });
    expect(find('3', '1')).toMatchObject({ enabled: false });
    expect(find('1', '3')).toBeUndefined();
  });

  describe('crear una solicitud', () => {
    const disable = {
      type: 'Canal', element: '1 Solicitudes Web', action: 'Deshabilitar', current: {}, proposed: {}, comment: '',
      entity: { type: 'CHANNEL' as const, key: '1', operation: 'DISABLE' as const },
    };

    it('queda pendiente con su tipo, clave y operación, y lo vigente no cambia', async () => {
      const before = await firstValueFrom(channelsProducts.channels());
      const created = await firstValueFrom(requests.create(disable));
      expect(created).toMatchObject({ status: 'pending', entityType: 'CHANNEL', entityKey: '1', operation: 'DISABLE' });
      expect(created).not.toHaveProperty('entity');
      expect(await firstValueFrom(requests.list({ status: 'pending' }))).toContainEqual(expect.objectContaining({ id: created.id }));
      expect(await firstValueFrom(channelsProducts.channels())).toEqual(before);
    });

    it('una segunda solicitud pendiente sobre el mismo elemento se rechaza (409 BA-CRE-3512), como el servicio', async () => {
      await firstValueFrom(requests.create(disable));
      await expect(firstValueFrom(requests.create(disable))).rejects.toMatchObject({ status: 409, code: 'BA-CRE-3512' });
      // Otro elemento sigue pudiendo pedirse.
      await expect(firstValueFrom(requests.create({ ...disable, entity: { type: 'CHANNEL', key: '2', operation: 'DISABLE' } }))).resolves.toBeTruthy();
    });

    it('el filtro de estado devuelve solo esas solicitudes', async () => {
      const pending = await firstValueFrom(requests.list({ status: 'pending' }));
      const all = await firstValueFrom(requests.list());
      expect(pending.every((r) => r.status === 'pending')).toBe(true);
      expect(all.length).toBeGreaterThanOrEqual(pending.length);
    });
  });

  it('versiones por canal y producto de los datos de demostración', async () => {
    const counts = await firstValueFrom(channelsProducts.versionCounts([]));
    expect(counts).not.toBeNull();
    expect(counts!.channels['1']).toBe(2);
    expect(counts!.channels['3']).toBe(0);
    expect(counts!.products['2']).toBe(5);
    expect(counts!.products['5']).toBe(0);
  });
});
