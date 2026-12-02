import { firstValueFrom, of } from 'rxjs';
import { Envelope, MAX_PAGE_SIZE, Page, readAllPages, unwrap } from './envelope';

// Origen: specs/003-canales-productos/spec.md (FR-001, FR-013) · tasks.md (T005)

const page = (items: number[], total: number, number = 1): Page<number> => ({ items, page: number, pageSize: MAX_PAGE_SIZE, total });

describe('envelope', () => {
  it('unwrap entrega el data de la envoltura del motor', async () => {
    const envelope: Envelope<{ a: number }> = { data: { a: 1 } };
    expect(await firstValueFrom(of(envelope).pipe(unwrap<{ a: number }>()))).toEqual({ a: 1 });
  });

  describe('readAllPages', () => {
    it('una sola página: una petición con el tamaño máximo', async () => {
      const calls: number[][] = [];
      const result = await firstValueFrom(
        readAllPages((p, size) => {
          calls.push([p, size]);
          return of(page([1, 2], 2));
        }),
      );
      expect(result).toEqual([1, 2]);
      expect(calls).toEqual([[1, 200]]);
    });

    it('varias páginas: sigue pidiendo hasta reunir el total, en orden', async () => {
      const pages: Record<number, Page<number>> = { 1: page([1, 2], 5, 1), 2: page([3, 4], 5, 2), 3: page([5], 5, 3) };
      const asked: number[] = [];
      const result = await firstValueFrom(
        readAllPages((p) => {
          asked.push(p);
          return of(pages[p]);
        }),
      );
      expect(result).toEqual([1, 2, 3, 4, 5]);
      expect(asked).toEqual([1, 2, 3]);
    });

    it('lista vacía: una petición y sin elementos', async () => {
      expect(await firstValueFrom(readAllPages(() => of(page([], 0))))).toEqual([]);
    });

    it('si el servicio devuelve una página vacía antes del total, se detiene (sin bucle)', async () => {
      let calls = 0;
      const result = await firstValueFrom(
        readAllPages(() => {
          calls++;
          return of(calls === 1 ? page([1], 9) : page([], 9, 2));
        }),
      );
      expect(result).toEqual([1]);
      expect(calls).toBe(2);
    });
  });
});
