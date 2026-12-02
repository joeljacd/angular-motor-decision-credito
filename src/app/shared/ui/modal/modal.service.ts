import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { ComponentType } from '@angular/cdk/portal';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ConfirmDialog, ConfirmOptions } from './confirm-dialog';

// Origen: specs/002-modulo-seguridad/spec.md (FR-001, FR-004, FR-005) · tasks.md (T021, T030, T044)
// Origen: specs/003-canales-productos/spec.md (FR-007, FR-014) · tasks.md (T037)

export interface ModalConfig<D = unknown> {
  /** Se recibe en el diálogo con `inject(DIALOG_DATA)`. */
  data?: D;
  /** Ancho CSS. Por defecto min(460px, 100%). */
  width?: string;
  /** Bloquea cierre con Esc / clic fuera (p. ej. operaciones en curso). */
  disableClose?: boolean;
  /** Distancia desde arriba. Si no viene, el modal se centra en la pantalla. */
  top?: string;
  /** `right` abre un **panel lateral** pegado al borde derecho y a todo el alto de la pantalla (animación de entrada desde la derecha), en vez de un modal centrado. */
  side?: 'right';
}

/**
 * Apertura de modales (CDK Dialog: foco atrapado, Esc, restauración de foco, scroll bloqueado).
 *
 *   // 1) Confirmación
 *   if (await this.modal.confirm({ title: '¿Cancelar?', message: '…', tone: 'danger' })) { … }
 *
 *   // 2) Componente propio (usar <ui-modal-frame> como contenedor visual)
 *   const ref = this.modal.open<MiDialog, Resultado, Datos>(MiDialog, { data });
 *   const result = await firstValueFrom(ref.closed);
 *   // dentro de MiDialog:  inject(DialogRef).close(valor)  ·  inject(DIALOG_DATA)
 */
@Injectable({ providedIn: 'root' })
export class ModalService {
  private readonly dialog = inject(Dialog);
  private readonly overlay = inject(Overlay);

  open<C, R = unknown, D = unknown>(component: ComponentType<C>, config: ModalConfig<D> = {}): DialogRef<R, C> {
    const sheet = config.side === 'right';
    return this.dialog.open<R, D, C>(component, {
      data: config.data,
      width: config.width ?? 'min(460px, 100%)',
      height: sheet ? '100dvh' : undefined,
      maxWidth: '100%',
      hasBackdrop: true,
      disableClose: config.disableClose ?? false,
      panelClass: sheet ? ['ui-modal-panel', 'ui-sheet-panel'] : 'ui-modal-panel',
      backdropClass: 'ui-modal-backdrop',
      autoFocus: 'first-tabbable',
      restoreFocus: true,
      positionStrategy: sheet ? this.overlay.position().global().right('0').top('0') : this.position(config.top),
      scrollStrategy: this.overlay.scrollStrategies.block(),
    });
  }

  /** Centrado en ambos ejes; con `top`, anclado a esa distancia. Un modal más alto que la pantalla hace scroll con el fondo (ver _overlay.scss). */
  private position(top?: string) {
    const strategy = this.overlay.position().global().centerHorizontally();
    return top ? strategy.top(top) : strategy.centerVertically();
  }

  /** Resuelve true solo si el usuario confirma. */
  async confirm(options: ConfirmOptions): Promise<boolean> {
    const ref = this.open<ConfirmDialog, boolean, ConfirmOptions>(ConfirmDialog, { data: options });
    return (await firstValueFrom(ref.closed, { defaultValue: false })) === true;
  }

  closeAll(): void {
    this.dialog.closeAll();
  }
}
