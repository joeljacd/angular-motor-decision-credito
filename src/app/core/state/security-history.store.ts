import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import {
  SecurityChange,
  SecurityEntity,
  SecurityHistoryApi,
  SecurityHistoryFilter,
} from '../api/security-history.api';
import { optionLabelKey } from '../auth/permission-catalog';
import { OptionKey } from '../auth/permissions';

// Origen: specs/002-modulo-seguridad/spec.md (FR-011, FR-016) · tasks.md (T014, T040)

/** Cambio listo para mostrar: tipo, campos y valores ya traducidos (misma forma que `ChangeLogEntry` del kit). */
export interface DescribedChange {
  id: number | string;
  at: string;
  by: string;
  subject: string;
  type: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}

const FIELD_LABEL: Record<string, string> = {
  status: 'users.col.status',
  jobTitle: 'users.edit.jobTitle',
  options: 'profiles.col.options',
  roles: 'profiles.col.roles',
  members: 'profiles.col.members',
  code: 'profiles.form.code',
  name: 'profiles.form.name',
  description: 'profiles.form.description',
};

/** Traduce tipo, nombres de campo y valores conocidos (estado, roles, opciones); `subject` lo resuelve la pantalla. */
export function describeChange(
  change: SecurityChange,
  subject: string,
  t: (key: string) => string,
): DescribedChange {
  const value = (field: string, v: unknown): unknown => {
    if (field === 'status' && typeof v === 'string') return t(`${change.entity}.status.${v.toLowerCase()}`);
    if (field === 'roles' && Array.isArray(v)) return v.map((r) => t(`me.cap.${r}`));
    if (field === 'options' && Array.isArray(v))
      return v.map((o) => t(optionLabelKey(o as OptionKey)));
    return v;
  };
  const values = (v: Record<string, unknown> | null) =>
    v &&
    Object.fromEntries(
      Object.entries(v).map(([field, x]) => [
        FIELD_LABEL[field] ? t(FIELD_LABEL[field]) : field,
        value(field, x),
      ]),
    );
  return {
    id: change.id,
    at: change.at,
    by: change.by,
    subject,
    type: t(`sec.change.${change.type}`),
    before: values(change.before),
    after: values(change.after),
  };
}

/**
 * Historial de seguridad de una pantalla (pestaña «Historial» de Usuarios o de Perfiles).
 * No es raíz: cada página lo provee (`providers: [SecurityHistoryStore]`) para tener su propio filtro.
 */
@Injectable()
export class SecurityHistoryStore {
  private readonly api = inject(SecurityHistoryApi);
  private request?: Subscription;

  readonly pageSize = 10;
  private readonly _filter = signal<SecurityHistoryFilter>({
    entity: 'user',
    page: 1,
    size: this.pageSize,
  });
  private readonly _items = signal<SecurityChange[]>([]);
  private readonly _total = signal(0);
  private readonly _loading = signal(false);
  private readonly _error = signal(false);

  readonly filter = this._filter.asReadonly();
  readonly items = this._items.asReadonly();
  readonly total = this._total.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.request?.unsubscribe());
  }

  /** Fija la entidad (persona o perfil), limpia los filtros y carga la primera página. */
  init(entity: SecurityEntity): void {
    this._filter.set({ entity, page: 1, size: this.pageSize });
    this.load();
  }

  /** Filtra por una persona (usuario de red) o un perfil (id); vacío = todos. */
  setKey(key: string): void {
    this.patch({ key: key || undefined, page: 1 });
  }

  /** Rango de fechas `yyyy-MM-dd`; vacío = sin límite. */
  setRange(from: string, to: string): void {
    this.patch({ from: from || undefined, to: to || undefined, page: 1 });
  }

  setPage(page: number): void {
    this.patch({ page });
  }

  /** Carga (o recarga) con el filtro actual; un error deja la lista vacía, sin datos viejos. */
  load(): void {
    this.request?.unsubscribe();
    this._loading.set(true);
    this._error.set(false);
    this.request = this.api.history(this._filter()).subscribe({
      next: (page) => {
        this._items.set(page.items);
        this._total.set(page.total);
        this._loading.set(false);
      },
      error: () => {
        this._items.set([]);
        this._total.set(0);
        this._error.set(true);
        this._loading.set(false);
      },
    });
  }

  private patch(change: Partial<SecurityHistoryFilter>): void {
    this._filter.update((f) => ({ ...f, ...change }));
    this.load();
  }
}
