import { TestBed } from '@angular/core/testing';
import { environment } from '@env/environment';
import { provideAppConfig } from './app-config';
import { DateFormatService } from './date-format.service';

// Origen: specs/003-canales-productos/spec.md (FR-016) · tasks.md (T003)

const pad = (n: number) => String(n).padStart(2, '0');

function service(overrides: Partial<typeof environment> = {}): DateFormatService {
  TestBed.configureTestingModule({ providers: [provideAppConfig({ ...environment, ...overrides })] });
  return TestBed.inject(DateFormatService);
}

describe('DateFormatService', () => {
  const LOCAL = new Date(2026, 10, 28, 21, 19, 5);

  it('por defecto muestra dd/MM/yyyy y dd/MM/yyyy HH:mm', () => {
    const dates = service();
    expect(dates.date(LOCAL)).toBe('28/11/2026');
    expect(dates.dateTime(LOCAL)).toBe('28/11/2026 21:19');
  });

  it('con otro parámetro cambia el formato de todo, sin tocar a quien lo usa', () => {
    const dates = service({ dateFormat: 'yyyy-MM-dd', dateTimeFormat: 'yyyy-MM-dd HH:mm' });
    expect(dates.date(LOCAL)).toBe('2026-11-28');
    expect(dates.dateTime(LOCAL)).toBe('2026-11-28 21:19');
  });

  it('una fecha ISO con zona se muestra en la hora local', () => {
    const iso = '2026-11-28T02:19:48.754939+00:00';
    const local = new Date(iso);
    const dates = service();
    expect(dates.date(iso)).toBe(`${pad(local.getDate())}/${pad(local.getMonth() + 1)}/${local.getFullYear()}`);
    expect(dates.dateTime(iso)).toBe(`${dates.date(iso)} ${pad(local.getHours())}:${pad(local.getMinutes())}`);
  });

  it.each([null, undefined, '', 'no es una fecha'])('%s no es una fecha: devuelve vacío', (value) => {
    const dates = service();
    expect(dates.date(value)).toBe('');
    expect(dates.dateTime(value)).toBe('');
  });

  describe('lectura', () => {
    it('parse lee el formato configurado (mediodía local si no trae hora) y rechaza lo que no coincide', () => {
      const dates = service();
      expect(dates.parse('28/11/2026')).toEqual(new Date(2026, 10, 28, 12));
      expect(dates.parse('28/11/2026 21:19')).toEqual(new Date(2026, 10, 28, 21, 19));
      expect(dates.parse('28/11/2026 texto de sobra')).toEqual(new Date(2026, 10, 28, 12));
      for (const bad of ['2026-11-28', '31/02/2026', '28/13/2026', 'x', '', null]) expect(dates.parse(bad)).toBeNull();
    });

    it('parse sigue el parámetro', () => {
      const dates = service({ dateFormat: 'yyyy-MM-dd', dateTimeFormat: 'yyyy-MM-dd HH:mm' });
      expect(dates.parse('2026-11-28')).toEqual(new Date(2026, 10, 28, 12));
      expect(dates.parse('2026-11-28 21:19')).toEqual(new Date(2026, 10, 28, 21, 19));
      expect(dates.parse('28/11/2026')).toBeNull();
    });

    it('ida y vuelta: lo que se formatea se vuelve a leer', () => {
      for (const config of [{}, { dateFormat: 'yyyy-MM-dd', dateTimeFormat: 'yyyy-MM-dd HH:mm' }]) {
        TestBed.resetTestingModule();
        const dates = service(config);
        expect(dates.parse(dates.dateTime(LOCAL))).toEqual(new Date(2026, 10, 28, 21, 19));
      }
    });

    it('toIsoDay da yyyy-MM-dd para comparar con los filtros de fecha; vacío si no se puede leer', () => {
      const dates = service();
      expect(dates.toIsoDay('28/11/2026 21:19')).toBe('2026-11-28');
      expect(dates.toIsoDay('basura')).toBe('');
    });

    it('daysUntil cuenta días enteros (negativo si ya pasó) y da NaN si no se puede leer', () => {
      const dates = service();
      const today = new Date(2026, 10, 22, 8, 30);
      expect(dates.daysUntil('22/11/2026', today)).toBe(0);
      expect(dates.daysUntil('25/11/2026', today)).toBe(3);
      expect(dates.daysUntil('20/11/2026', today)).toBe(-2);
      expect(dates.daysUntil('nada', today)).toBeNaN();
    });
  });
});
