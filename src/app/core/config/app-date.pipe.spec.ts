import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env/environment';
import { provideAppConfig } from './app-config';
import { AppDatePipe, AppDateTimePipe } from './app-date.pipe';

// Origen: specs/003-canales-productos/spec.md (FR-016) · tasks.md (T004)

@Component({
  imports: [AppDatePipe, AppDateTimePipe],
  template: `<span class="d">{{ value() | appDate }}</span><span class="t">{{ value() | appDateTime }}</span>`,
})
class Host {
  value = signal<Date | null>(new Date(2026, 10, 28, 21, 19));
}

describe('appDate y appDateTime', () => {
  const render = (overrides: Partial<typeof environment> = {}) => {
    TestBed.configureTestingModule({ providers: [provideAppConfig({ ...environment, ...overrides })] });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const text = (cls: string) => (fixture.nativeElement as HTMLElement).querySelector(cls)!.textContent;
    return { fixture, text };
  };

  it('usan el formato configurado', () => {
    const { text } = render();
    expect(text('.d')).toBe('28/11/2026');
    expect(text('.t')).toBe('28/11/2026 21:19');
  });

  it('siguen el parámetro', () => {
    const { text } = render({ dateFormat: 'yyyy-MM-dd', dateTimeFormat: 'yyyy-MM-dd HH:mm' });
    expect(text('.d')).toBe('2026-11-28');
    expect(text('.t')).toBe('2026-11-28 21:19');
  });

  it('sin fecha no muestran nada', () => {
    const { fixture, text } = render();
    fixture.componentInstance.value.set(null);
    fixture.detectChanges();
    expect(text('.d')).toBe('');
    expect(text('.t')).toBe('');
  });
});
