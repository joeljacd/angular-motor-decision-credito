import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ChangeRequest } from '@core/api/change-requests.api';
import { ChannelProduct, MasterCode } from '@core/api/channels-products.api';
import { provideTestApp } from '../../../testing';
import { ChannelProductMatrix, MatrixToggle } from './channel-product-matrix';

// Origen: specs/003-canales-productos/spec.md (FR-004, FR-005, FR-010, FR-014) · tasks.md (T017, T034)

const code = (c: string, name: string, enabled = true): MasterCode => ({
  code: c, name, enabled, rowVersion: 1, updatedBy: 's', updatedAt: '', createdBy: 's', createdAt: '',
});
const combo = (channel: string, product: string, enabled: boolean): ChannelProduct => ({
  channel, product, enabled, rowVersion: 1, updatedBy: 's', updatedAt: '', createdBy: 's', createdAt: '',
});
const PENDING: ChangeRequest = {
  id: '9', type: 'Canal–producto', element: '1/2', action: 'Habilitar', requester: 'aperez', date: '01/12/2026', expiresAt: '16/12/2026',
  status: 'pending', current: {}, proposed: {}, comment: '', entityType: 'CHANNEL_PRODUCT', entityKey: '1/2', operation: 'ENABLE',
};

@Component({
  imports: [ChannelProductMatrix],
  template: `<app-channel-product-matrix
    [channels]="channels"
    [products]="products"
    [combos]="combos"
    [pendingOf]="pendingOf"
    [lockReason]="lockReason()"
    (toggle)="toggled.push($event)"
  />`,
})
class Host {
  channels = [code('1', 'Solicitudes Web'), code('2', 'Agencias'), code('4', 'Call Center', false)];
  products = [code('1', 'Auto Plan'), code('2', 'Consumo'), code('5', 'Hipotecario', false)];
  // 1/1 habilitada · 1/2 existente deshabilitada (con solicitud pendiente) · 2/1 habilitada · el resto no existe.
  combos = [combo('1', '1', true), combo('1', '2', false), combo('2', '1', true)];
  pendingOf = (key: string): ChangeRequest | undefined => (key === '1/2' ? PENDING : undefined);
  lockReason = signal<string | null>(null);
  toggled: MatrixToggle[] = [];
}

describe('ChannelProductMatrix', () => {
  let fixture: ComponentFixture<Host>;
  const el = () => fixture.nativeElement as HTMLElement;
  const cell = (channel: string, product: string) =>
    Array.from(el().querySelectorAll<HTMLButtonElement>('button.switch')).find((b) => b.getAttribute('aria-label')!.startsWith(`${channel} `) && b.getAttribute('aria-label')!.includes(` / ${product} `))!;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestApp() });
    fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
  });

  it('canales en filas y productos en columnas, con encabezados de fila y de columna', () => {
    const columns = Array.from(el().querySelectorAll('thead th[scope="col"]')).map((h) => h.textContent!.trim());
    expect(columns).toEqual(['Canal \\ Producto', '1 Auto Plan', '2 Consumo', '5 Hipotecario']);
    const rows = Array.from(el().querySelectorAll('tbody th[scope="row"]')).map((h) => h.textContent!.trim());
    expect(rows).toEqual(['1 Solicitudes Web', '2 Agencias', '4 Call Center']);
    expect(el().querySelectorAll('button.switch').length).toBe(9);
  });

  it('cada interruptor se anuncia con su canal y su producto y dice su estado', () => {
    expect(cell('1', '1').getAttribute('aria-label')).toBe('1 Solicitudes Web / 1 Auto Plan');
    expect(cell('1', '1').getAttribute('role')).toBe('switch');
    expect(cell('1', '1').getAttribute('aria-checked')).toBe('true');
    expect(cell('1', '2').getAttribute('aria-checked')).toBe('false');
    expect(cell('2', '2').getAttribute('aria-checked')).toBe('false');
    const states = Array.from(cell('2', '2').parentElement!.querySelectorAll('.sr-only')).map((s) => s.textContent!.trim());
    expect(states).toEqual(['Sin combinación']);
    expect(Array.from(cell('1', '1').parentElement!.querySelectorAll('.sr-only')).map((s) => s.textContent!.trim())).toEqual(['Habilitada']);
    expect(Array.from(cell('1', '2').parentElement!.querySelectorAll('.sr-only')).map((s) => s.textContent!.trim())).toEqual(['Deshabilitada']);
  });

  it('una celda libre dice qué pediría al activarse: habilitar si está apagada y deshabilitar si está encendida', () => {
    expect(cell('1', '1').getAttribute('title')).toBe('Solicitar deshabilitar');
    expect(cell('2', '2').getAttribute('title')).toBe('Solicitar habilitar');
  });

  it('fila o columna de un canal o producto deshabilitado se atenúa y sus celdas se bloquean con el motivo', () => {
    for (const [c, p] of [['4', '1'], ['1', '5'], ['4', '5']]) {
      const button = cell(c, p);
      expect(button.disabled).toBe(true);
      expect(button.getAttribute('title')).toBe('Canal o producto deshabilitado');
      expect(button.closest('.cell')!.classList.contains('dim')).toBe(true);
    }
    expect(cell('1', '1').closest('.cell')!.classList.contains('dim')).toBe(false);
  });

  it('una celda con solicitud pendiente muestra la marca y se bloquea', () => {
    expect(cell('1', '2').disabled).toBe(true);
    expect(cell('1', '2').getAttribute('title')).toBe('Hay una solicitud pendiente');
    expect(cell('1', '2').parentElement!.querySelector('ui-pending-mark')!.textContent).toContain('Cambio pendiente');
    expect(el().querySelectorAll('ui-pending-mark').length).toBe(1);
  });

  describe('toggle', () => {
    it('emite el canal, el producto y el estado actual de la celda', () => {
      cell('1', '1').click();
      cell('2', '2').click();
      const [on, none] = fixture.componentInstance.toggled;
      expect(on).toMatchObject({ state: 'on', channel: { code: '1' }, product: { code: '1' } });
      expect(none).toMatchObject({ state: 'none', channel: { code: '2' }, product: { code: '2' } });
    });

    it('una celda existente deshabilitada emite `off`', () => {
      // La existente deshabilitada (1/2) está bloqueada por su solicitud pendiente: se prueba en otra matriz sin pendiente.
      const second = TestBed.createComponent(Host);
      second.componentInstance.pendingOf = () => undefined;
      second.detectChanges();
      const button = Array.from((second.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button.switch')).find((b) =>
        b.getAttribute('aria-label')!.startsWith('1 Solicitudes Web / 2 Consumo'),
      )!;
      button.click();
      expect(second.componentInstance.toggled[0]).toMatchObject({ state: 'off' });
    });

    it('una celda bloqueada no emite nada', () => {
      cell('4', '1').click();
      cell('1', '2').click();
      expect(fixture.componentInstance.toggled).toEqual([]);
    });
  });

  it('con un motivo global (sin capacidad *Solicitar*, firma no disponible) todas quedan bloqueadas con ese motivo', () => {
    fixture.componentInstance.lockReason.set('No tienes la capacidad Solicitar');
    fixture.detectChanges();
    const buttons = Array.from(el().querySelectorAll<HTMLButtonElement>('button.switch'));
    expect(buttons.every((b) => b.disabled)).toBe(true);
    expect(buttons.every((b) => b.getAttribute('title') === 'No tienes la capacidad Solicitar')).toBe(true);
    buttons[0].click();
    expect(fixture.componentInstance.toggled).toEqual([]);
  });

  it('la matriz se desplaza sin perder encabezados: región enfocable con encabezados fijos', () => {
    const region = el().querySelector('[role="region"]')!;
    expect(region.getAttribute('tabindex')).toBe('0');
    expect(region.classList.contains('matrix-wrap')).toBe(true);
    expect(el().querySelector('thead th[scope="col"]')).not.toBeNull();
    expect(el().querySelector('tbody th[scope="row"]')).not.toBeNull();
  });

  it('los canales (filas) son encabezados de fila propios, con el estilo de texto normal del prototipo; los de elementos deshabilitados se atenúan', () => {
    const heads = Array.from(el().querySelectorAll<HTMLElement>('tbody th.rowhead'));
    expect(heads.map((h) => h.textContent!.trim())).toEqual(['1 Solicitudes Web', '2 Agencias', '4 Call Center']);
    expect(heads.map((h) => h.classList.contains('dim'))).toEqual([false, false, true]);
    const columns = Array.from(el().querySelectorAll<HTMLElement>('thead th[scope="col"]:not(.corner)'));
    expect(columns.map((h) => h.classList.contains('dim'))).toEqual([false, false, true]);
  });

  it('muestra la pista de que cada interruptor crea una solicitud', () => {
    expect(el().querySelector('.hint')!.textContent).toContain('Cada interruptor crea una solicitud de cambio');
  });
});
