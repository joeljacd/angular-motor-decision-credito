import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { ChangeRequest } from '@core/api/change-requests.api';
import { CellState, ChannelProduct, comboKey, MasterCode } from '@core/api/channels-products.api';
import { I18nService, TPipe } from '@core/i18n';
import { UiPendingMark } from '@shared/ui';

// Origen: specs/003-canales-productos/spec.md (FR-004, FR-005, FR-010, FR-014) · tasks.md (T017, T034)

/** Celda que el usuario quiere cambiar. */
export interface MatrixToggle {
  channel: MasterCode;
  product: MasterCode;
  /** Estado actual de la celda: define la operación que se pide. */
  state: CellState;
}

/**
 * Matriz canal–producto: canales en filas y productos en columnas; cada celda tiene un interruptor con su estado (no existe, existe deshabilitada o
 * habilitada). Un canal o producto deshabilitado atenúa su fila o columna y bloquea sus celdas. **Solo muestra y avisa**: quien la usa decide qué pedir
 * al recibir `toggle`; la celda sigue como estaba hasta que se apruebe el cambio.
 *   <app-channel-product-matrix [channels]="…" [products]="…" [combos]="…" [pendingOf]="…" [lockReason]="…" (toggle)="…" />
 */
@Component({
  selector: 'app-channel-product-matrix',
  imports: [TPipe, UiPendingMark],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './channel-product-matrix.scss',
  templateUrl: './channel-product-matrix.html',
})
export class ChannelProductMatrix {
  private readonly i18n = inject(I18nService);

  readonly channels = input.required<MasterCode[]>();
  readonly products = input.required<MasterCode[]>();
  readonly combos = input.required<ChannelProduct[]>();
  /** Solicitud pendiente de una combinación (por su clave `canal/producto`), si existe. */
  readonly pendingOf = input<(key: string) => ChangeRequest | undefined>(() => undefined);
  /** Motivo por el que no se puede pedir ningún cambio (sin la capacidad *Solicitar*, firma no disponible…); `null` = se puede. */
  readonly lockReason = input<string | null>(null);

  readonly toggle = output<MatrixToggle>();

  private readonly byKey = computed(() => new Map(this.combos().map((c) => [comboKey(c.channel, c.product), c])));

  protected state(channel: MasterCode, product: MasterCode): CellState {
    const combo = this.byKey().get(comboKey(channel.code, product.code));
    return !combo ? 'none' : combo.enabled ? 'on' : 'off';
  }

  protected pending(channel: MasterCode, product: MasterCode): ChangeRequest | undefined {
    return this.pendingOf()(comboKey(channel.code, product.code));
  }

  /** Motivo del bloqueo de una celda, o `null` si se puede cambiar. */
  protected blockedReason(channel: MasterCode, product: MasterCode): string | null {
    if (this.lockReason()) return this.lockReason();
    if (!channel.enabled || !product.enabled) return this.i18n.t('cp.blocked.disabled');
    if (this.pending(channel, product)) return this.i18n.t('cp.blocked.pending');
    return null;
  }

  /** Texto del interruptor: el motivo si está bloqueado y, si no, lo que pediría al activarse. */
  protected title(channel: MasterCode, product: MasterCode): string {
    return this.blockedReason(channel, product) ?? this.i18n.t(this.state(channel, product) === 'on' ? 'cp.action.disable' : 'cp.action.enable');
  }

  protected label(channel: MasterCode, product: MasterCode): string {
    return this.i18n.t('cp.matrix.cell', { channel: `${channel.code} ${channel.name}`, product: `${product.code} ${product.name}` });
  }

  protected stateLabel(channel: MasterCode, product: MasterCode): string {
    return this.i18n.t(`cp.matrix.${this.state(channel, product)}`);
  }

  protected request(channel: MasterCode, product: MasterCode): void {
    if (this.blockedReason(channel, product)) return;
    this.toggle.emit({ channel, product, state: this.state(channel, product) });
  }
}
