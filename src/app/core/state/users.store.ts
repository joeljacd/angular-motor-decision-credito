import { computed, inject, Injectable, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { readApiError } from '../api/api-error';
import { UsersApi } from '../api/users.api';
import { User, UserStatus } from '../auth/auth.models';

// Origen: specs/002-modulo-seguridad/spec.md (FR-003, FR-004, FR-007, FR-011, FR-013, SC-003) · tasks.md (T016, T022, T035, T039)

/** Filtros de «Usuarios». `profile`: '' = todos, 'none' = sin perfil, o el id del perfil. */
export interface UserFilters {
  q: string;
  profile: string;
  status: '' | UserStatus;
}
export const EMPTY_USER_FILTERS: UserFilters = { q: '', profile: '', status: '' };

/** Cambios que permite la pantalla: cargo y estado (el perfil se asigna en Perfiles). */
export interface UserEdit {
  status?: UserStatus;
  jobTitle?: string;
}

/** Quita tildes y pasa a minúsculas para comparar texto. */
export const normalizeText = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Personas del portal (pantalla Usuarios, nombres en Solicitudes y lista de personas en Perfiles).
 * Filtra y pagina en el cliente (hasta 500; la paginación del servicio queda fuera de alcance) y aplica solo
 * lo que responde el servicio: nada cambia localmente antes de la respuesta (FR-007).
 */
@Injectable({ providedIn: 'root' })
export class UsersStore {
  private readonly api = inject(UsersApi);
  private readonly _items = signal<User[]>([]);
  private readonly _loading = signal(false);
  private readonly _loaded = signal(false);
  private readonly _error = signal(false);
  private readonly _filters = signal<UserFilters>({ ...EMPTY_USER_FILTERS });
  private readonly _page = signal(1);
  private readonly _size = signal(10);

  readonly items = this._items.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly loaded = this._loaded.asReadonly();
  readonly error = this._error.asReadonly();
  readonly filters = this._filters.asReadonly();
  readonly page = this._page.asReadonly();
  readonly size = this._size.asReadonly();

  private readonly names = computed(() => new Map(this._items().map((u) => [u.username, u.name])));

  /** Coincidencias por usuario o nombre (sin tildes ni mayúsculas), perfil y estado. Se recalcula solo (sin llamar al servicio). */
  readonly filtered = computed(() => {
    const f = this._filters();
    const q = normalizeText(f.q.trim());
    return this._items().filter(
      (u) =>
        (!q || normalizeText(u.username).includes(q) || normalizeText(u.name).includes(q)) &&
        (!f.profile || (f.profile === 'none' ? u.profile === null : u.profile === Number(f.profile))) &&
        (!f.status || u.status === f.status),
    );
  });
  readonly pageItems = computed(() => this.filtered().slice((this._page() - 1) * this._size(), this._page() * this._size()));
  readonly counts = computed(() => {
    const all = this._items();
    const count = (s: UserStatus) => all.filter((u) => u.status === s).length;
    return { total: all.length, pending: count('pending'), active: count('active'), inactive: count('inactive') };
  });

  /** Nombre completo de un usuario de red (cae al usuario si aún no se cargó la lista). */
  nameOf(username: string | undefined): string {
    return username ? this.names().get(username) || username : '—';
  }

  find(username: string): User | undefined {
    return this._items().find((u) => u.username === username);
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
        this._items.set([]); // sin datos viejos
        this._loaded.set(false);
        this._error.set(true);
        this._loading.set(false);
      },
    });
  }

  /** Recarga y avisa cuándo llegaron los datos actuales (p. ej. tras un conflicto 409). */
  refresh(): Observable<User[]> {
    return this.api.list().pipe(
      tap((items) => {
        this._items.set(items);
        this._loaded.set(true);
        this._error.set(false);
      }),
    );
  }

  setFilters(filters: UserFilters): void {
    this._filters.set({ ...filters });
    this._page.set(1);
  }

  clearFilters(): void {
    this.setFilters(EMPTY_USER_FILTERS);
  }

  setPage(page: number): void {
    this._page.set(page);
  }

  setSize(size: number): void {
    this._size.set(size);
    this._page.set(1);
  }

  /** Pre-alta con usuario de red y correo: la persona queda pendiente, sin perfil ni nombre (llega con su primer ingreso). */
  create(username: string, email: string): Observable<User> {
    return this.api.create(username.trim().toLowerCase(), email.trim()).pipe(tap((created) => this._items.update((list) => [...list, created])));
  }

  /** Cargo y/o estado con el `rowVersion` vigente; un 409 recarga la lista para mostrar los datos actuales. */
  update(username: string, changes: UserEdit): Observable<User> {
    const rowVersion = this.find(username)?.rowVersion ?? 0;
    return this.api.update(username, { ...changes, rowVersion }).pipe(
      tap({
        next: (updated) => this.replace(updated),
        error: (err: unknown) => {
          if (readApiError(err).status === 409) this.load(true);
        },
      }),
    );
  }

  setStatus(username: string, status: UserStatus): Observable<User> {
    return this.update(username, { status });
  }

  /** Reemplaza una fila con la respuesta del servicio (también lo usa Perfiles tras mover personas). */
  replace(updated: User): void {
    this._items.update((list) => list.map((u) => (u.username === updated.username ? updated : u)));
  }
}
