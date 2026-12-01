import { computed, inject, Injectable, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { readApiError } from '../api/api-error';
import { ProfileDraft, ProfilesApi, ProfileSaveResult } from '../api/profiles.api';
import { ActiveState, Profile } from '../auth/auth.models';
import { modulesOf, PermissionModuleId } from '../auth/permission-catalog';
import { normalizeText, UsersStore } from './users.store';

// Origen: specs/002-modulo-seguridad/spec.md (FR-005, FR-007, FR-011, FR-015) · tasks.md (T026)

export interface ProfileFilters {
  q: string;
  module: '' | PermissionModuleId;
  status: '' | ActiveState;
}
export const EMPTY_PROFILE_FILTERS: ProfileFilters = { q: '', module: '', status: '' };

/**
 * Perfiles (pantalla Perfiles y nombres de perfil en Usuarios). Guardar un perfil incluye sus personas en una sola
 * operación; después se recarga `UsersStore` porque el servicio pudo mover o dejar sin perfil a otras personas.
 */
@Injectable({ providedIn: 'root' })
export class ProfilesStore {
  private readonly api = inject(ProfilesApi);
  private readonly users = inject(UsersStore);
  private readonly _items = signal<Profile[]>([]);
  private readonly _loading = signal(false);
  private readonly _loaded = signal(false);
  private readonly _error = signal(false);
  private readonly _filters = signal<ProfileFilters>({ ...EMPTY_PROFILE_FILTERS });

  readonly items = this._items.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly loaded = this._loaded.asReadonly();
  readonly error = this._error.asReadonly();
  readonly filters = this._filters.asReadonly();

  readonly byId = computed(() => new Map(this._items().map((p) => [p.id, p])));
  readonly filtered = computed(() => {
    const f = this._filters();
    const q = normalizeText(f.q.trim());
    return this._items().filter(
      (p) =>
        (!q || normalizeText(p.name).includes(q) || normalizeText(p.code).includes(q)) &&
        (!f.status || p.status === f.status) &&
        (!f.module || modulesOf(p.options).includes(f.module)),
    );
  });

  /** Nombre del perfil, o null si no tiene (o aún no se cargó). */
  nameOf(id: number | null): string | null {
    return id === null ? null : (this.byId().get(id)?.name ?? null);
  }

  load(force = false): void {
    if (this._loading() || (this._loaded() && !force)) return;
    this._loading.set(true);
    this._error.set(false);
    this.api.list().subscribe({
      next: (items) => {
        this._items.set(items);
        this._loaded.set(true);
        this._loading.set(false);
      },
      error: () => {
        this._items.set([]);
        this._loaded.set(false);
        this._error.set(true);
        this._loading.set(false);
      },
    });
  }

  /** Recarga y avisa cuándo llegaron los datos actuales (p. ej. tras un conflicto 409). */
  refresh(): Observable<Profile[]> {
    return this.api.list().pipe(
      tap((items) => {
        this._items.set(items);
        this._loaded.set(true);
        this._error.set(false);
      }),
    );
  }

  setFilters(filters: ProfileFilters): void {
    this._filters.set({ ...filters });
  }

  clearFilters(): void {
    this.setFilters(EMPTY_PROFILE_FILTERS);
  }

  create(draft: ProfileDraft): Observable<ProfileSaveResult> {
    return this.api.create(draft).pipe(tap({ next: () => this.afterSave(), error: (e: unknown) => this.onError(e) }));
  }

  update(id: number, draft: ProfileDraft): Observable<ProfileSaveResult> {
    const rowVersion = this.byId().get(id)?.rowVersion ?? 0;
    return this.api.update(id, draft, rowVersion).pipe(tap({ next: () => this.afterSave(), error: (e: unknown) => this.onError(e) }));
  }

  setStatus(id: number, status: ActiveState): Observable<Profile> {
    const rowVersion = this.byId().get(id)?.rowVersion ?? 0;
    return this.api.setStatus(id, status, rowVersion).pipe(
      tap({
        next: (updated) => this._items.update((list) => list.map((p) => (p.id === updated.id ? updated : p))),
        error: (e: unknown) => this.onError(e),
      }),
    );
  }

  /** El servicio pudo mover personas entre perfiles: se recargan perfiles (miembros) y usuarios. */
  private afterSave(): void {
    this.load(true);
    this.users.load(true);
  }

  private onError(err: unknown): void {
    if (readApiError(err).status === 409) this.load(true);
  }
}
