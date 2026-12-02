import { addDays } from './date';

// Origen: specs/003-canales-productos/spec.md (FR-016) · tasks.md (T025)

describe('addDays', () => {
  it('suma días sin tocar la fecha original', () => {
    const base = new Date(2026, 10, 28, 9, 30);
    const result = addDays(base, 15);
    expect(result).toEqual(new Date(2026, 11, 13, 9, 30));
    expect(base).toEqual(new Date(2026, 10, 28, 9, 30));
  });

  it('cruza el fin de mes y de año', () => {
    expect(addDays(new Date(2026, 11, 30, 12), 3)).toEqual(new Date(2027, 0, 2, 12));
  });

  it('con días negativos resta', () => {
    expect(addDays(new Date(2026, 10, 1, 12), -1)).toEqual(new Date(2026, 9, 31, 12));
  });
});
