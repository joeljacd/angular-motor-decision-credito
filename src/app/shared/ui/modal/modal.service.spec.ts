import { ApplicationRef, ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTestApp } from '../../../testing';
import { ModalService } from './modal.service';
import { UiModalFrame } from './modal-frame';

// Origen: specs/003-canales-productos/spec.md (FR-007, FR-014) · tasks.md (T037)

@Component({
  selector: 'app-probe',
  imports: [UiModalFrame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ui-modal-frame title="Prueba" [sheet]="true"><p class="probe">contenido</p></ui-modal-frame>`,
})
class Probe {}

describe('ModalService', () => {
  let modal: ModalService;
  const tick = () => TestBed.inject(ApplicationRef).tick();
  const pane = () => document.querySelector<HTMLElement>('.cdk-overlay-pane')!;
  const wrapper = () => pane().parentElement as HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestApp() });
    modal = TestBed.inject(ModalService);
  });
  afterEach(() => modal.closeAll());

  it('por defecto abre un modal centrado, con su ancho y sin clase de panel lateral', async () => {
    modal.open(Probe, { width: '400px' });
    await vi.waitFor(() => {
      tick();
      expect(pane()).not.toBeNull();
    });
    expect(pane().classList.contains('ui-modal-panel')).toBe(true);
    expect(pane().classList.contains('ui-sheet-panel')).toBe(false);
    expect(wrapper().style.alignItems).toBe('center');
    expect(wrapper().style.justifyContent).toBe('center');
  });

  it('con side: right abre un panel lateral: pegado a la derecha y arriba, a todo el alto y con el ancho pedido', async () => {
    modal.open(Probe, { width: 'min(480px, 100%)', side: 'right' });
    await vi.waitFor(() => {
      tick();
      expect(pane()).not.toBeNull();
    });
    expect(pane().classList.contains('ui-sheet-panel')).toBe(true);
    expect(pane().style.height).toBe('100dvh');
    expect(pane().style.width).toBe('min(480px, 100%)');
    expect(wrapper().style.justifyContent).toBe('flex-end');
    expect(wrapper().style.alignItems).toBe('flex-start');
  });

  it('el contenido del panel lateral usa el marco en modo «sheet» (encabezado y pie fijos, cuerpo con scroll)', async () => {
    modal.open(Probe, { side: 'right' });
    await vi.waitFor(() => {
      tick();
      expect(document.querySelector('ui-modal-frame')).not.toBeNull();
    });
    const frame = document.querySelector<HTMLElement>('ui-modal-frame')!;
    expect(frame.classList.contains('sheet')).toBe(true);
    expect(frame.style.padding).toBe('0px');
    expect(frame.querySelector('.probe')!.textContent).toBe('contenido');
  });

  it('closeAll cierra el panel', async () => {
    modal.open(Probe, { side: 'right' });
    await vi.waitFor(() => {
      tick();
      expect(pane()).not.toBeNull();
    });
    modal.closeAll();
    tick();
    await vi.waitFor(() => {
      tick();
      expect(document.querySelector('.cdk-overlay-pane')).toBeNull();
    });
  });
});

/** Marco fuera de un modal: el modo «sheet» solo agrega su clase y quita el relleno. */
describe('UiModalFrame (modo panel lateral)', () => {
  @Component({ imports: [UiModalFrame], template: `<ui-modal-frame title="T" [sheet]="sheet()">x</ui-modal-frame>` })
  class Host {
    sheet = signal(false);
  }
  let fixture: ComponentFixture<Host>;
  const frame = () => (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('ui-modal-frame')!;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestApp() });
    fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
  });

  it('normal: con relleno y sin la clase sheet', () => {
    expect(frame().classList.contains('sheet')).toBe(false);
    expect(frame().style.padding).toBe('24px');
  });

  it('sheet: clase sheet y sin relleno', () => {
    fixture.componentInstance.sheet.set(true);
    fixture.detectChanges();
    expect(frame().classList.contains('sheet')).toBe(true);
    expect(frame().style.padding).toBe('0px');
  });
});
