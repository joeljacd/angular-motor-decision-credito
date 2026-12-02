import { map, Observable, of, switchMap } from 'rxjs';

// Origen: specs/003-canales-productos/spec.md (FR-001, FR-013) · tasks.md (T005)

/** Envoltura del motor: `{ success, data, error, meta }`. El portal solo lee `data`. */
export interface Envelope<T> {
  data: T;
}

/** `pipe(unwrap<Tipo>())`: de la envoltura del motor a su `data`. */
export const unwrap = <T>() => map((envelope: Envelope<T>) => envelope.data);

/** Página de un listado del servicio (`GET /channels`, `/products`, `/change-requests`…). */
export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

/** Máximo que acepta el servicio por página. */
export const MAX_PAGE_SIZE = 200;

/**
 * Pide `page = 1, 2, …` hasta reunir `total` elementos y entrega la lista completa. Es para listados chicos (decenas de elementos)
 * que el portal filtra en el navegador. Si el servicio responde una página vacía antes de llegar al total, se detiene (no se queda en bucle).
 */
export function readAllPages<T>(fetchPage: (page: number, pageSize: number) => Observable<Page<T>>): Observable<T[]> {
  const from = (page: number, so_far: T[]): Observable<T[]> =>
    fetchPage(page, MAX_PAGE_SIZE).pipe(
      switchMap((result) => {
        const all = [...so_far, ...result.items];
        return result.items.length > 0 && all.length < result.total ? from(page + 1, all) : of(all);
      }),
    );
  return from(1, []);
}
