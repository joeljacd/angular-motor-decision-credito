import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ApplicationRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ModalService } from '@shared/ui';
import { provideTestApp } from '../../../testing';
import { ChangeConfirmData, ChangeConfirmDialog } from './change-confirm-dialog';

// Origen: specs/003-canales-productos/spec.md (FR-009, FR-011, FR-014) · tasks.md (T020, T031)

const DATA: ChangeConfirmData = {
  title: '¿Solicitar deshabilitar 1 Solicitudes Web?',
  body: 'Al aprobarse, el motor dejará de evaluar sus combinaciones.',
  tone: 'warning',
};

describe('ChangeConfirmDialog', () => {
  describe('contenido', () => {
    let fixture: ComponentFixture<ChangeConfirmDialog>;
    const close = vi.fn();
    const el = () => fixture.nativeElement as HTMLElement;
    const button = (text: string) => Array.from(el().querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent?.includes(text))!;
    const mount = (data: ChangeConfirmData) => {
      close.mockReset();
      TestBed.configureTestingModule({ providers: [...provideTestApp(), { provide: DialogRef, useValue: { close } }, { provide: DIALOG_DATA, useValue: data }] });
      fixture = TestBed.createComponent(ChangeConfirmDialog);
      fixture.detectChanges();
    };

    it('muestra la pregunta, el efecto al aprobarse y que no rige hasta su aprobación', () => {
      mount(DATA);
      expect(el().textContent).toContain('¿Solicitar deshabilitar 1 Solicitudes Web?');
      expect(el().textContent).toContain('Al aprobarse, el motor dejará de evaluar sus combinaciones.');
      expect(el().textContent).toContain('Este cambio no rige hasta que otro aprobador lo apruebe.');
    });

    it('«Confirmar» devuelve true y «Cancelar» devuelve false', () => {
      mount(DATA);
      button('Confirmar').click();
      expect(close).toHaveBeenLastCalledWith(true);
      button('Cancelar').click();
      expect(close).toHaveBeenLastCalledWith(false);
    });

    it('el foco inicial queda en «Cancelar», no en «Confirmar»', () => {
      mount(DATA);
      expect(button('Cancelar').hasAttribute('cdkFocusInitial')).toBe(true);
      expect(button('Confirmar').hasAttribute('cdkFocusInitial')).toBe(false);
    });

    it('modo aviso: solo informa, con un botón «Cerrar» y sin «Confirmar» ni la nota de que no rige', () => {
      mount({ title: '«Solicitar eliminar» está en construcción', body: 'Todavía no se puede.', notice: true });
      expect(el().textContent).toContain('«Solicitar eliminar» está en construcción');
      expect(el().textContent).not.toContain('no rige hasta');
      expect(button('Confirmar')).toBeUndefined();
      expect(button('Cancelar')).toBeUndefined();
      expect(button('Cerrar')!.hasAttribute('cdkFocusInitial')).toBe(true);
      button('Cerrar')!.click();
      expect(close).toHaveBeenLastCalledWith(false);
    });

    it('al deshabilitar el efecto se marca como advertencia; al habilitar, no', () => {
      mount(DATA);
      expect(el().querySelector('p.body')!.classList.contains('warning')).toBe(true);
      TestBed.resetTestingModule();
      mount({ ...DATA, tone: 'info' });
      expect(el().querySelector('p.body')!.classList.contains('warning')).toBe(false);
    });
  });

  describe('abierto como modal', () => {
    beforeEach(() => TestBed.configureTestingModule({ providers: provideTestApp() }));
    afterEach(() => TestBed.inject(ModalService).closeAll());

    it('el foco empieza en «Cancelar» y Escape cierra sin confirmar', async () => {
      const ref = TestBed.inject(ModalService).open<ChangeConfirmDialog, boolean, ChangeConfirmData>(ChangeConfirmDialog, { data: DATA });
      // Sin zona, el modal se dibuja cuando la aplicación corre su detección de cambios.
      await vi.waitFor(() => {
        TestBed.inject(ApplicationRef).tick();
        expect(document.activeElement?.textContent).toContain('Cancelar');
      });
      const closed = firstValueFrom(ref.closed, { defaultValue: undefined });
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true }));
      expect(await closed).not.toBe(true);
    });
  });
});
