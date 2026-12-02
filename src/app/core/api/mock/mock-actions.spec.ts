import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { provideTestApp } from '../../../testing';
import { ActionsApi } from '../actions.api';
import { readApiError } from '../api-error';
import { ChangeRequestsApi } from '../change-requests.api';

// Origen: specs/004-acciones/spec.md (FR-001, FR-005, FR-008) · tasks.md (T007)

describe('simulador de acciones', () => {
  let api: ActionsApi;
  let requests: ChangeRequestsApi;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestApp() });
    api = TestBed.inject(ActionsApi);
    requests = TestBed.inject(ChangeRequestsApi);
  });

  const create = (key: string, operation: 'CREATE' | 'UPDATE' | 'DISABLE', value?: Record<string, unknown>) =>
    firstValueFrom(requests.create({ type: 'Acción', element: key, action: 'x', current: {}, proposed: {}, comment: '', entity: { type: 'ACTION', key, operation, value } }));

  const usageByCode = async () => Promise.all(['C', 'E', 'B', 'R'].map(async (c) => ({ c, u: await firstValueFrom(api.usage(c)) })));

  it('devuelve las 5 acciones del prototipo ordenadas por severidad, una inactiva', async () => {
    const rows = await firstValueFrom(api.actions());
    expect(rows.map((a) => a.code)).toEqual(['C', 'E', 'B', 'R', 'M']);
    expect(rows.filter((a) => !a.active).map((a) => a.code)).toEqual(['M']);
    expect(rows.filter((a) => a.stops).map((a) => a.code)).toEqual(['B', 'R']);
  });

  it('el uso sale del borrador: una acción usada lista políticas y una sin uso, nada', async () => {
    const all = await usageByCode();
    const used = all.find((x) => x.u.length > 0)!;
    expect(used).toBeDefined();
    expect(used.u[0]).toMatchObject({ channelCode: '1', productCode: '1', flowStatus: 'DRAFT' });
    expect(['PASS', 'FAIL', 'MISSING']).toContain(used.u[0].result);
  });

  it('el uso de un código que no existe es 404', async () => {
    await expect(firstValueFrom(api.usage('ZZ'))).rejects.toMatchObject({ status: 404 });
  });

  it('un alta con un código existente responde BA-CRE-1211 en entityKey', async () => {
    const error = await create('C', 'CREATE', { name: 'X', severity: 70, color: 'VERDE', stopsEvaluation: false, active: true }).catch((e) => e);
    expect(readApiError(error)).toMatchObject({ status: 400, code: 'BA-CRE-1211', fields: ['entityKey'] });
  });

  it('una severidad usada por otra acción responde BA-CRE-1220 en severity, también al editar', async () => {
    const error = await create('D', 'CREATE', { name: 'X', severity: 10, color: 'VERDE', stopsEvaluation: false, active: true }).catch((e) => e);
    expect(readApiError(error)).toMatchObject({ status: 400, code: 'BA-CRE-1220', fields: ['severity'] });
    const edit = await create('E', 'UPDATE', { name: 'ECA', severity: 10, color: 'AMARILLO', stopsEvaluation: false, active: true }).catch((e) => e);
    expect(readApiError(edit).code).toBe('BA-CRE-1220');
  });

  it('desactivar una acción en uso responde BA-CRE-4302 con sus políticas', async () => {
    const used = (await usageByCode()).find((x) => x.u.length)!;
    const info = readApiError(await create(used.c, 'DISABLE').catch((e) => e));
    expect(info).toMatchObject({ status: 422, code: 'BA-CRE-4302' });
    expect(info.policies).toEqual(used.u.map((u) => u.policyCode));
  });

  it('desactivar una acción sin uso crea la solicitud pendiente', async () => {
    const free = (await usageByCode()).find((x) => !x.u.length);
    expect(free).toBeDefined();
    const created = await create(free!.c, 'DISABLE');
    expect(created).toMatchObject({ status: 'pending', entityType: 'ACTION', entityKey: free!.c, operation: 'DISABLE' });
  });

  it('quitar «Activa» con UPDATE de una acción en uso también responde BA-CRE-4302', async () => {
    const used = (await usageByCode()).find((x) => x.u.length)!;
    const a = (await firstValueFrom(api.actions())).find((r) => r.code === used.c)!;
    const error = await create(a.code, 'UPDATE', { name: a.name, severity: a.severity, color: 'VERDE', stopsEvaluation: a.stops, active: false }).catch((e) => e);
    expect(readApiError(error).code).toBe('BA-CRE-4302');
  });
});
