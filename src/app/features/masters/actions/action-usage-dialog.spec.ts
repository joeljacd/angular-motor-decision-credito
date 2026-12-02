import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActionUsage } from '@core/api/actions.api';
import { provideTestApp } from '../../../testing';
import { ActionUsageData, ActionUsageDialog } from './action-usage-dialog';

// Origen: specs/004-acciones/spec.md (FR-008, FR-013) · tasks.md (T016)

const use = (policyCode: string, result: ActionUsage['result'] = 'PASS', flowStatus: ActionUsage['flowStatus'] = 'PUBLISHED'): ActionUsage => ({
  policyCode, result, channelCode: '1', productCode: '1', flowVersion: 3, flowStatus,
});

describe('ActionUsageDialog', () => {
  let fixture: ComponentFixture<ActionUsageDialog>;
  const close = vi.fn();
  const el = () => fixture.nativeElement as HTMLElement;
  const button = (text: string) => Array.from(el().querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent!.includes(text))!;
  const open = (data: ActionUsageData) => {
    close.mockReset();
    TestBed.configureTestingModule({ providers: [...provideTestApp(), { provide: DialogRef, useValue: { close } }, { provide: DIALOG_DATA, useValue: data }] });
    fixture = TestBed.createComponent(ActionUsageDialog);
    fixture.detectChanges();
  };

  describe('modo aviso (la acción está en uso)', () => {
    it('muestra «No se puede desactivar X», cuántas políticas la usan y la lista con resultado, canal, producto y versión', () => {
      open({ mode: 'blocked', code: 'C', name: 'COBIS', usage: [use('PA-001A'), use('PA-002', 'FAIL', 'DRAFT'), use('PA-003', 'MISSING')] });
      expect(el().textContent).toContain('No se puede desactivar C');
      expect(el().textContent).toContain('La acción C · COBIS está en uso en 3 resultados de políticas:');
      const items = Array.from(el().querySelectorAll('li')).map((li) => li.textContent!.replace(/\s+/g, ' ').trim());
      expect(items).toEqual([
        'PA-001A (Cumple) · 1 / 1 · v3 Publicada',
        'PA-002 (No cumple) · 1 / 1 · v3 Borrador',
        'PA-003 (Dato faltante) · 1 / 1 · v3 Publicada',
      ]);
    });

    it('«Entendido» cierra sin confirmar y no hay botón de confirmar', () => {
      open({ mode: 'blocked', code: 'C', name: 'COBIS', usage: [use('PA-001A')] });
      expect(el().textContent).not.toContain('Confirmar');
      button('Entendido').click();
      expect(close).toHaveBeenCalledWith(false);
    });

    it('la lista se desplaza dentro de su cuadro y se puede enfocar con el teclado', () => {
      open({ mode: 'blocked', code: 'C', name: 'COBIS', usage: Array.from({ length: 40 }, (_, i) => use(`PA-${i}`)) });
      const list = el().querySelector<HTMLElement>('ul.list')!;
      expect(list.getAttribute('tabindex')).toBe('0');
      expect(list.getAttribute('aria-label')).toBe('Políticas que usan la acción');
      expect(list.querySelectorAll('li').length).toBe(40);
    });

    it('si el servicio rechazó con BA-CRE-4302 solo trae los códigos de política: se listan sin el detalle', () => {
      open({ mode: 'blocked', code: 'R', name: 'RECHAZO TOTAL', policies: ['PA-001A', 'PA-002'] });
      expect(el().textContent).toContain('está en uso en 2 resultados de políticas:');
      expect(Array.from(el().querySelectorAll('li')).map((li) => li.textContent!.trim())).toEqual(['PA-001A', 'PA-002']);
    });

    it('si no se sabe dónde se usa, lo dice sin lista ni cantidad inventada', () => {
      open({ mode: 'blocked', code: 'R', name: 'RECHAZO TOTAL', policies: [] });
      expect(el().textContent).toContain('está en uso en alguna política de una versión en borrador o publicada.');
      expect(el().querySelector('ul')).toBeNull();
    });
  });

  describe('modo confirmación (sin uso)', () => {
    beforeEach(() => open({ mode: 'confirm', code: 'E', name: 'ECA', usage: [] }));

    it('pregunta «¿Solicitar desactivar E?» y explica que no rige hasta que otro aprobador lo apruebe', () => {
      expect(el().textContent).toContain('¿Solicitar desactivar E?');
      expect(el().textContent).toContain('No está en uso en ninguna política.');
      expect(el().textContent).toContain('Este cambio no rige hasta que otro aprobador lo apruebe.');
    });

    it('«Confirmar» devuelve true y «Cancelar» devuelve false', () => {
      button('Confirmar').click();
      expect(close).toHaveBeenLastCalledWith(true);
      button('Cancelar').click();
      expect(close).toHaveBeenLastCalledWith(false);
    });

    it('el foco empieza en «Cancelar» para que Enter no confirme por descuido', () => {
      expect(button('Cancelar').hasAttribute('cdkFocusInitial')).toBe(true);
      expect(button('Confirmar').hasAttribute('cdkFocusInitial')).toBe(false);
    });
  });
});
