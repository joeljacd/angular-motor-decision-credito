import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ChangeRequest } from '@core/api/change-requests.api';
import { provideTestApp } from '../../../../testing';
import { UiPendingMark } from './pending-mark';

// Origen: specs/003-canales-productos/spec.md (FR-010, FR-014) · tasks.md (T015, T032)

const REQUEST: ChangeRequest = {
  id: '9', type: 'Canal', element: '1', action: 'Deshabilitar', requester: 'aperez', date: '01/12/2026', expiresAt: '16/12/2026',
  status: 'pending', current: {}, proposed: {}, comment: '', entityType: 'CHANNEL', entityKey: '1', operation: 'DISABLE',
};

@Component({ imports: [UiPendingMark], template: `<ui-pending-mark [request]="request()" />` })
class Host {
  request = signal<ChangeRequest>(REQUEST);
}

describe('UiPendingMark', () => {
  let fixture: ComponentFixture<Host>;
  const el = () => fixture.nativeElement as HTMLElement;
  const mark = () => el().querySelector<HTMLElement>('.mark')!;
  const detail = () => el().querySelector<HTMLElement>('[role="tooltip"]')!;
  const fire = (target: HTMLElement, type: string, init?: KeyboardEventInit) => {
    target.dispatchEvent(type === 'keydown' ? new KeyboardEvent(type, init) : new Event(type));
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestApp() });
    fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
  });

  it('muestra «Cambio pendiente» y empieza con el detalle cerrado', () => {
    expect(mark().textContent).toContain('Cambio pendiente');
    expect(mark().textContent).toContain('Cambio pendiente · 9');
    expect(detail().classList.contains('open')).toBe(false);
  });

  it('es alcanzable por teclado y su detalle está enlazado con aria-describedby', () => {
    expect(mark().getAttribute('tabindex')).toBe('0');
    expect(mark().getAttribute('aria-describedby')).toBe(detail().id);
    expect(detail().id).toBeTruthy();
  });

  it('con el cursor muestra número de solicitud, solicitante y fecha; al salir lo cierra', () => {
    fire(mark(), 'mouseenter');
    expect(detail().classList.contains('open')).toBe(true);
    for (const text of ['Solicitud', '9', 'Solicitante', 'aperez', 'Fecha', '01/12/2026']) expect(detail().textContent).toContain(text);
    fire(mark(), 'mouseleave');
    expect(detail().classList.contains('open')).toBe(false);
  });

  it('con el foco del teclado lo muestra y al salir lo cierra', () => {
    fire(mark(), 'focus');
    expect(detail().classList.contains('open')).toBe(true);
    fire(mark(), 'blur');
    expect(detail().classList.contains('open')).toBe(false);
  });

  it('Escape lo cierra', () => {
    fire(mark(), 'focus');
    fire(mark(), 'keydown', { key: 'Escape' });
    expect(detail().classList.contains('open')).toBe(false);
  });

  it('no tiene enlace: ni <a> ni href', () => {
    expect(el().querySelector('a')).toBeNull();
    expect(el().querySelector('[href]')).toBeNull();
  });

  it('muestra la fecha como llega (el adaptador ya la formateó con el parámetro) y se actualiza con otra solicitud', () => {
    fixture.componentInstance.request.set({ ...REQUEST, id: '10', requester: 'lmora', date: '2026-12-02' });
    fixture.detectChanges();
    fire(mark(), 'focus');
    expect(detail().textContent).toContain('lmora');
    expect(detail().textContent).toContain('2026-12-02');
  });

  it('dos marcas tienen detalles con ids distintos', () => {
    const second = TestBed.createComponent(Host);
    second.detectChanges();
    const other = (second.nativeElement as HTMLElement).querySelector('[role="tooltip"]')!.id;
    expect(other).not.toBe(detail().id);
  });
});
