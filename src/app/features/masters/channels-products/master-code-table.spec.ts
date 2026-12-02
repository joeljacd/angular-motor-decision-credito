import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ChangeRequest } from '@core/api/change-requests.api';
import { MasterCode } from '@core/api/channels-products.api';
import { provideTestApp } from '../../../testing';
import { MasterCodeTable, PAGE_SIZE } from './master-code-table';

// Origen: specs/003-canales-productos/spec.md (FR-003, FR-009, FR-010, FR-014) · tasks.md (T016, T032, T038)

const row = (code: string, name: string, enabled = true): MasterCode => ({
  code, name, enabled, rowVersion: 1, updatedBy: 'system', updatedAt: '', createdBy: 'system', createdAt: '',
});
const PENDING: ChangeRequest = {
  id: '9', type: 'Canal', element: '2', action: 'Deshabilitar', requester: 'aperez', date: '01/12/2026', expiresAt: '16/12/2026',
  status: 'pending', current: {}, proposed: {}, comment: '', entityType: 'CHANNEL', entityKey: '2', operation: 'DISABLE',
};

@Component({
  imports: [MasterCodeTable],
  template: `
    <ng-template #actions let-row><button class="act" type="button">Editar {{ row.code }}</button></ng-template>
    <app-master-code-table [rows]="rows()" [kind]="kind()" [pendingOf]="pendingOf" [versionOf]="versionOf" [rowActions]="withActions() ? actions : null" />
  `,
})
class Host {
  rows = signal<MasterCode[]>([]);
  kind = signal<'channel' | 'product'>('channel');
  withActions = signal(true);
  pendingOf = (code: string): ChangeRequest | undefined => (code === '2' ? PENDING : undefined);
  versions: Record<string, number | null> = { '1': 2, '4': 0 };
  versionOf = (code: string): number | null => this.versions[code] ?? null;
}

describe('MasterCodeTable', () => {
  let fixture: ComponentFixture<Host>;
  const el = () => fixture.nativeElement as HTMLElement;
  const bodyRows = () => Array.from(el().querySelectorAll('tbody tr'));
  const codes = () => bodyRows().map((r) => r.querySelector('td')!.textContent!.trim());
  const set = (rows: MasterCode[]) => {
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

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestApp() });
    fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
  });

  it('muestra código, nombre, habilitado traducido (Sí/No) y versiones, como el prototipo', () => {
    set([row('1', 'Solicitudes Web'), row('4', 'Call Center', false), row('7', 'Nuevo')]);
    const headers = Array.from(el().querySelectorAll('th')).map((h) => h.textContent!.trim());
    expect(headers).toEqual(['Código', 'Nombre', 'Habilitado', 'Versiones', 'Acciones']);
    expect(el().textContent).not.toMatch(/true|false/i);
    const cells = bodyRows().map((r) => Array.from(r.querySelectorAll('td')).slice(0, 4).map((c) => c.textContent!.trim()));
    // El 7 no tiene versiones conocidas: se muestra «—» (distinto de 0).
    expect(cells).toEqual([
      ['1', 'Solicitudes Web', 'Sí', '2'],
      ['4', 'Call Center', 'No', '0'],
      ['7', 'Nuevo', 'Sí', '—'],
    ]);
  });

  it('el encabezado «Acciones» queda alineado a la derecha', () => {
    set([row('1', 'Web')]);
    expect(el().querySelector('th.actions')!.textContent!.trim()).toBe('Acciones');
  });

  it('filtro compacto: «Filtrar», «Todos los estados» y «N registros vigentes», con etiquetas para lectores de pantalla', () => {
    set([row('1', 'Web'), row('2', 'Agencias')]);
    expect(el().querySelector('input')!.getAttribute('placeholder')).toBe('Filtrar');
    expect(Array.from(el().querySelectorAll('select option')).map((o) => o.textContent!.trim())).toEqual(['Todos los estados', 'Habilitado', 'Deshabilitado']);
    expect(el().querySelector('.count')!.textContent!.trim()).toBe('2 registros vigentes');
    expect(Array.from(el().querySelectorAll('.toolbar .sr-only')).map((l) => l.textContent!.trim())).toEqual(['Código o nombre', 'Estado']);
  });

  it('el contador usa el singular con un solo registro y el plural en los demás casos', () => {
    const count = () => el().querySelector('.count')!.textContent!.trim();
    set([row('1', 'Web')]);
    expect(count()).toBe('1 registro vigente');
    set([row('1', 'Web'), row('2', 'Agencias')]);
    expect(count()).toBe('2 registros vigentes');
    typeFilter('zzz');
    expect(count()).toBe('0 registros vigentes');
    typeFilter('agencias');
    expect(count()).toBe('1 registro vigente');
  });

  it('el pie dice «Mostrando a–b de n» y cambia con la página y los filtros', () => {
    set(Array.from({ length: 25 }, (_, i) => row(String(i + 1), `Canal ${i + 1}`)));
    const showing = () => el().querySelector('.showing')!.textContent!.trim();
    expect(showing()).toBe('Mostrando 1–10 de 25');
    el().querySelector<HTMLButtonElement>('button[aria-label="Siguiente"]')!.click();
    fixture.detectChanges();
    expect(showing()).toBe('Mostrando 11–20 de 25');
    typeFilter('Canal 2');
    expect(showing()).toBe('Mostrando 1–7 de 7');
  });

  it('atenúa las filas deshabilitadas', () => {
    set([row('1', 'Web'), row('4', 'Call Center', false)]);
    expect(bodyRows().map((r) => r.classList.contains('off'))).toEqual([false, true]);
  });

  it('el contador de registros se anuncia (aria-live)', () => {
    set([row('1', 'Web'), row('2', 'Agencias')]);
    const count = el().querySelector('.count')!;
    expect(count.getAttribute('aria-live')).toBe('polite');
    expect(count.textContent).toContain('2 registros');
  });

  describe('filtros', () => {
    const DATA = [row('1', 'Solicitudes Web'), row('2', 'Agencias'), row('3', 'Banca Móvil'), row('4', 'Call Center', false)];

    it('por texto: código o nombre, sin tildes ni mayúsculas', () => {
      set(DATA);
      typeFilter('movil');
      expect(codes()).toEqual(['3']);
      typeFilter('  AGENCIAS ');
      expect(codes()).toEqual(['2']);
      typeFilter('4');
      expect(codes()).toEqual(['4']);
    });

    it('por estado: habilitado o deshabilitado', () => {
      set(DATA);
      chooseState('Deshabilitado');
      expect(codes()).toEqual(['4']);
      chooseState('Habilitado');
      expect(codes()).toEqual(['1', '2', '3']);
      chooseState('Todos los estados');
      expect(codes()).toEqual(['1', '2', '3', '4']);
    });

    it('sin coincidencias muestra «Sin resultados con estos filtros» y «Limpiar filtros» los quita', () => {
      set(DATA);
      typeFilter('zzz');
      expect(el().querySelector('table')).toBeNull();
      expect(el().textContent).toContain('Sin resultados con estos filtros.');
      Array.from(el().querySelectorAll('button')).find((b) => b.textContent!.includes('Limpiar filtros'))!.click();
      fixture.detectChanges();
      expect(codes()).toEqual(['1', '2', '3', '4']);
    });
  });

  it('sin canales (o sin productos) invita a pedir el primero', () => {
    set([]);
    expect(el().textContent).toContain('Aún no hay canales. Pide el primero con «+ Canal».');
    fixture.componentInstance.kind.set('product');
    fixture.detectChanges();
    expect(el().textContent).toContain('Aún no hay productos. Pide el primero con «+ Producto».');
  });

  it('pagina de 10 en 10 y vuelve a la primera página al filtrar', () => {
    set(Array.from({ length: 25 }, (_, i) => row(String(i + 1), `Canal ${i + 1}`)));
    expect(bodyRows().length).toBe(PAGE_SIZE);
    const next = el().querySelector<HTMLButtonElement>('button[aria-label="Siguiente"]')!;
    next.click();
    fixture.detectChanges();
    expect(codes()[0]).toBe('11');
    typeFilter('Canal 2');
    expect(codes()[0]).toBe('2');
  });

  it('marca «Cambio pendiente» solo en la fila con solicitud pendiente', () => {
    set([row('1', 'Web'), row('2', 'Agencias')]);
    const marks = bodyRows().map((r) => r.querySelector('ui-pending-mark')?.textContent?.includes('Cambio pendiente') ?? false);
    expect(marks).toEqual([false, true]);
    expect(bodyRows()[1].querySelector('ui-pending-mark')!.textContent).toContain('Cambio pendiente · 9');
  });

  it('pone las acciones de la plantilla en cada fila (y ninguna si no hay plantilla)', () => {
    set([row('1', 'Web'), row('2', 'Agencias')]);
    expect(Array.from(el().querySelectorAll('.act')).map((b) => b.textContent!.trim())).toEqual(['Editar 1', 'Editar 2']);
    fixture.componentInstance.withActions.set(false);
    fixture.detectChanges();
    expect(el().querySelectorAll('.act').length).toBe(0);
  });
});
