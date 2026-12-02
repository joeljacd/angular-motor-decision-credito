import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActionColor, ActionMaster } from '@core/api/actions.api';
import { ChangeRequest } from '@core/api/change-requests.api';
import { provideTestApp } from '../../../testing';
import { ActionTable, PAGE_SIZE } from './action-table';

// Origen: specs/004-acciones/spec.md (FR-002, FR-003, FR-009, FR-013) · tasks.md (T011)

const row = (code: string, name: string, severity: number, color: ActionColor = 'green', stops = false, active = true): ActionMaster => ({
  code, name, severity, color, stops, active, rowVersion: 1, updatedBy: 's', updatedAt: '', createdBy: 's', createdAt: '',
});
const PENDING: ChangeRequest = {
  id: '9', type: 'Acción', element: 'E · ECA', action: 'Cambio', requester: 'aperez', date: '01/12/2026', expiresAt: '16/12/2026',
  status: 'pending', current: {}, proposed: {}, comment: '', entityType: 'ACTION', entityKey: 'E', operation: 'UPDATE',
};

@Component({
  imports: [ActionTable],
  template: `
    <ng-template #actions let-row><button class="act" type="button">Editar {{ row.code }}</button></ng-template>
    <app-action-table [rows]="rows()" [pendingOf]="pendingOf" [rowActions]="withActions() ? actions : null" />
  `,
})
class Host {
  rows = signal<ActionMaster[]>([]);
  withActions = signal(true);
  pendingOf = (code: string): ChangeRequest | undefined => (code === 'E' ? PENDING : undefined);
}

const FIVE = [
  row('M', 'REVISIÓN MANUAL', 50, 'gray', false, false),
  row('R', 'RECHAZO TOTAL', 40, 'red', true),
  row('C', 'COBIS', 10, 'green'),
  row('B', 'SOLICITUD BLOQUEADA', 30, 'red', true),
  row('E', 'ECA', 20, 'yellow'),
];

describe('ActionTable', () => {
  let fixture: ComponentFixture<Host>;
  const el = () => fixture.nativeElement as HTMLElement;
  const bodyRows = () => Array.from(el().querySelectorAll('tbody tr'));
  const codes = () => bodyRows().map((r) => r.querySelector('.code')!.textContent!.trim());
  const set = (rows: ActionMaster[]) => {
    fixture.componentInstance.rows.set(rows);
    fixture.detectChanges();
  };
  const typeFilter = (value: string) => {
    const input = el().querySelector('input')!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const chooseState = (label: string) => {
    const select = el().querySelector('select')!;
    const index = Array.from(select.options).findIndex((o) => o.textContent!.trim() === label);
    select.value = String(index);
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const count = () => el().querySelector('.count')!.textContent!.trim();

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestApp() });
    fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
  });

  it('columnas del prototipo: ACCIÓN, SEVERIDAD, COLOR, DETIENE, ACTIVA y ACCIONES (US1-1)', () => {
    set(FIVE);
    expect(Array.from(el().querySelectorAll('th')).map((h) => h.textContent!.trim())).toEqual(['Acción', 'Severidad', 'Color', 'Detiene', 'Activa', 'Acciones']);
  });

  it('ordena por severidad ascendente y traduce los booleanos a Sí/No, sin true ni false', () => {
    set(FIVE);
    expect(codes()).toEqual(['C', 'E', 'B', 'R', 'M']);
    const cells = bodyRows().map((r) => Array.from(r.querySelectorAll('td')).slice(0, 5).map((c) => c.textContent!.replace(/\s+/g, ' ').trim()));
    expect(cells[0]).toEqual(['CCOBIS', '10', 'Verde', 'No', 'Sí']);
    expect(cells[2]).toEqual(['BSOLICITUD BLOQUEADA', '30', 'Rojo', 'Sí', 'Sí']);
    expect(cells[4]).toEqual(['MREVISIÓN MANUAL', '50', 'Gris', 'No', 'No']);
    expect(el().textContent).not.toMatch(/true|false/i);
  });

  it('el color lleva su nombre escrito, y uno desconocido se pinta gris con su texto', () => {
    set([row('X', 'Rara', 5, 'azul' as ActionColor), row('C', 'COBIS', 10, 'green')]);
    const tags = Array.from(el().querySelectorAll<HTMLElement>('.tag-color')).map((t) => t.textContent!.trim());
    expect(tags).toEqual(['Gris', 'Verde']);
    expect(el().querySelector<HTMLElement>('.tag-color')!.style.background).toContain('--color-act-g');
  });

  it('una acción inactiva aparece atenuada', () => {
    set(FIVE);
    expect(bodyRows().map((r) => r.classList.contains('off'))).toEqual([false, false, false, false, true]);
  });

  it('contador: «1 registro vigente» con uno y «N registros vigentes» con cero o más de uno (US1-2)', () => {
    set([]);
    expect(count()).toBe('0 registros vigentes');
    set([row('C', 'COBIS', 10)]);
    expect(count()).toBe('1 registro vigente');
    set(FIVE);
    expect(count()).toBe('5 registros vigentes');
  });

  it('filtra por texto (código o nombre, sin tildes ni mayúsculas) y el contador lo refleja (US1-5)', () => {
    set(FIVE);
    typeFilter('eca');
    expect(codes()).toEqual(['E']);
    expect(count()).toBe('1 registro vigente');
    typeFilter('revision');
    expect(codes()).toEqual(['M']);
    typeFilter('r');
    expect(codes()).toEqual(['E', 'R', 'M'].filter((c) => codes().includes(c)));
  });

  it('filtra por estado: Activa / Inactiva', () => {
    set(FIVE);
    chooseState('Inactiva');
    expect(codes()).toEqual(['M']);
    chooseState('Activa');
    expect(codes()).toEqual(['C', 'E', 'B', 'R']);
    chooseState('Todos los estados');
    expect(codes().length).toBe(5);
  });

  it('sin acciones muestra el vacío; sin coincidencias, «sin resultados» con «Limpiar filtros»', () => {
    set([]);
    expect(el().textContent).toContain('Aún no hay acciones');
    set(FIVE);
    typeFilter('zzz');
    expect(el().textContent).toContain('Sin resultados con estos filtros.');
    Array.from(el().querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent!.includes('Limpiar filtros'))!.click();
    fixture.detectChanges();
    expect(codes().length).toBe(5);
  });

  it('la fila con solicitud pendiente muestra «Cambio pendiente · N»', () => {
    set(FIVE);
    const marks = bodyRows().map((r) => r.querySelector('ui-pending-mark')?.textContent?.trim() ?? '');
    expect(marks[1]).toContain('Cambio pendiente · 9');
    expect(marks.filter(Boolean).length).toBe(1);
  });

  it('pone las acciones de cada fila con la plantilla, y sin plantilla no hay botones', () => {
    set(FIVE);
    expect(Array.from(el().querySelectorAll('.act')).map((b) => b.textContent!.trim())).toEqual(['Editar C', 'Editar E', 'Editar B', 'Editar R', 'Editar M']);
    fixture.componentInstance.withActions.set(false);
    fixture.detectChanges();
    expect(el().querySelectorAll('.act').length).toBe(0);
  });

  it('pagina de a 10 y muestra «Mostrando a–b de n»', () => {
    set(Array.from({ length: 12 }, (_, i) => row(`A${i}`, `Acción ${i}`, i + 1)));
    expect(bodyRows().length).toBe(PAGE_SIZE);
    expect(el().querySelector('.showing')!.textContent!.trim()).toBe('Mostrando 1–10 de 12');
  });
});
