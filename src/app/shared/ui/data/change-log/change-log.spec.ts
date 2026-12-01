import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTestApp } from '../../../../testing';
import { ChangeLogEntry, ChangeLogRange, UiChangeLog } from './change-log';

// Origen: specs/002-modulo-seguridad/spec.md (FR-016) · tasks.md (T015)

const ROWS: ChangeLogEntry[] = [
  {
    id: 1,
    at: '20/11/2026 10:10',
    by: 'mfcevallos',
    subject: 'Ana Pérez',
    type: 'Estado',
    before: { status: 'Activo' },
    after: { status: 'Inactivo' },
  },
  {
    id: 2,
    at: '19/11/2026 09:00',
    by: 'lmora',
    subject: 'Aprobador',
    type: 'Roles del motor',
    before: null,
    after: { roles: ['request', 'approve'], extra: { a: 1 }, empty: [] },
  },
];

describe('UiChangeLog', () => {
  let fixture: ComponentFixture<UiChangeLog>;
  const el = () => fixture.nativeElement as HTMLElement;
  const set = (
    inputs: Partial<Record<'items' | 'total' | 'loading' | 'error' | 'page', unknown>>,
  ) => {
    for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestApp() });
    fixture = TestBed.createComponent(UiChangeLog);
  });

  it('se crea con el filtro de fechas', () => {
    set({ items: [] });
    expect(el().querySelectorAll('input[type="date"]').length).toBe(2);
  });

  it('carga: muestra el esqueleto y lo anuncia', () => {
    set({ items: ROWS, loading: true });
    expect(el().querySelector('ui-table-skeleton')).not.toBeNull();
    expect(el().querySelector('[aria-live]')?.textContent).toContain('Cargando historial');
    expect(el().querySelector('table')).toBeNull();
  });

  it('error: mensaje y «Reintentar» emite retry', () => {
    const retry = vi.fn();
    fixture.componentInstance.retry.subscribe(retry);
    set({ items: [], error: true });
    expect(el().textContent).toContain('No se pudo cargar el historial.');
    (el().querySelector('ui-empty-state button') as HTMLButtonElement).click();
    expect(retry).toHaveBeenCalled();
  });

  it('vacío: sin cambios registrados', () => {
    set({ items: [] });
    expect(el().textContent).toContain('Sin cambios registrados');
  });

  it('éxito: una fila por cambio con antes y después legibles', () => {
    set({ items: ROWS, total: 2 });
    const rows = el().querySelectorAll('tbody tr');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('status: Activo');
    expect(rows[0].textContent).toContain('status: Inactivo');
    expect(rows[1].textContent).toContain('roles: request, approve');
    expect(rows[1].textContent).toContain('extra: {"a":1}');
    expect(rows[1].textContent).toContain('empty: —');
    expect(rows[1].querySelectorAll('td')[4].textContent?.trim()).toBe('—');
    expect(el().querySelector('ui-pagination')).not.toBeNull();
  });

  it('cambiar las fechas emite el rango completo', () => {
    const ranges: ChangeLogRange[] = [];
    fixture.componentInstance.rangeChange.subscribe((r) => ranges.push(r));
    set({ items: [] });
    const [from, to] = Array.from(el().querySelectorAll<HTMLInputElement>('input[type="date"]'));
    from.value = '2026-11-01';
    from.dispatchEvent(new Event('input'));
    to.value = '2026-11-30';
    to.dispatchEvent(new Event('input'));
    expect(ranges).toEqual([
      { from: '2026-11-01', to: '' },
      { from: '2026-11-01', to: '2026-11-30' },
    ]);
  });

  it('la paginación actualiza la página (two-way)', () => {
    set({ items: ROWS, total: 25 });
    const next = el().querySelector<HTMLButtonElement>(
      'ui-pagination button[aria-label="Siguiente"]',
    )!;
    next.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.page()).toBe(2);
  });
});
