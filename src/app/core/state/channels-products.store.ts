import { computed, inject, Injectable, signal } from '@angular/core';
import { finalize, forkJoin } from 'rxjs';
import { CellState, ChannelProduct, ChannelsProductsApi, comboKey, MasterCode, VersionCounts } from '../api/channels-products.api';

// Origen: specs/003-canales-productos/spec.md (FR-001, FR-002, FR-003, FR-004) · tasks.md (T011, T030)

/** Canales, productos y combinaciones vigentes. Solo lectura: los cambios son solicitudes (`ChannelsProductsRequests`). */
@Injectable({ providedIn: 'root' })
export class ChannelsProductsStore {
  private readonly api = inject(ChannelsProductsApi);

  private readonly _channels = signal<MasterCode[]>([]);
  private readonly _products = signal<MasterCode[]>([]);
  private readonly _combos = signal<ChannelProduct[]>([]);
  private readonly _versions = signal<VersionCounts | null>(null);
  private readonly _loading = signal(false);
  private readonly _loaded = signal(false);
  private readonly _error = signal(false);

  readonly channels = this._channels.asReadonly();
  readonly products = this._products.asReadonly();
  readonly combos = this._combos.asReadonly();
  /** Versiones de flujo por canal y producto; `null` mientras no llegan o si no se pudieron obtener. */
  readonly versions = this._versions.asReadonly();
  readonly loading = this._loading.asReadonly();
  /** Solo es verdadero cuando llegaron los tres listados. */
  readonly loaded = this._loaded.asReadonly();
  readonly error = this._error.asReadonly();

  private readonly comboByKey = computed(() => new Map(this._combos().map((c) => [comboKey(c.channel, c.product), c])));

  /** Versiones de flujo de un canal o producto; `null` si no se conocen (aún no llegan, sin permiso o error). Un código sin combinaciones tiene 0. */
  versionsOf(kind: 'channel' | 'product', code: string): number | null {
    const counts = this._versions();
    return counts ? (counts[kind === 'channel' ? 'channels' : 'products'][code] ?? 0) : null;
  }

  /** Estado de una celda de la matriz: no existe, existe deshabilitada o existe habilitada. */
  cellState(channel: string, product: string): CellState {
    const combo = this.comboByKey().get(comboKey(channel, product));
    return !combo ? 'none' : combo.enabled ? 'on' : 'off';
  }

  /** Trae los tres listados juntos; si falla cualquiera, no queda ningún dato viejo (FR-003). */
  load(force = false): void {
    if (this._loading() || (this._loaded() && !force)) return;
    this._loading.set(true);
    this._error.set(false);
    forkJoin({ channels: this.api.channels(), products: this.api.products(), combos: this.api.channelProducts() })
      .pipe(finalize(() => this._loading.set(false)))
      .subscribe({
        next: ({ channels, products, combos }) => {
          this._channels.set(channels);
          this._products.set(products);
          this._combos.set(combos);
          this._loaded.set(true);
          // Las versiones llegan aparte y no bloquean ni hacen fallar la pantalla: sin ellas, la columna muestra «—».
          this.api.versionCounts(combos).subscribe({ next: (v) => this._versions.set(v), error: () => this._versions.set(null) });
        },
        error: () => {
          this._channels.set([]);
          this._products.set([]);
          this._combos.set([]);
          this._versions.set(null);
          this._loaded.set(false);
          this._error.set(true);
        },
      });
  }

  reset(): void {
    this._channels.set([]);
    this._products.set([]);
    this._combos.set([]);
    this._versions.set(null);
    this._loaded.set(false);
    this._error.set(false);
  }
}
