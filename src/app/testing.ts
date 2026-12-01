import { provideZonelessChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { environment } from '@env/environment';
import { provideAppConfig } from '@core/config/app-config';
import { MOCK_LATENCY_MS } from '@core/api/mock/mock-latency';
import { mockApiProviders } from '@core/api/mock/mock.providers';

// Origen: specs/002-modulo-seguridad/spec.md (FR-001) · tasks.md (T040)

/**
 * Providers comunes para specs: simuladores sin latencia, router vacío y configuración con mocks.
 * Siempre usa los simuladores, aunque `environment.development.ts` tenga `useMocks: false` para probar contra dev.
 */
export const provideTestApp = () => [
  provideZonelessChangeDetection(),
  provideAppConfig({ ...environment, useMocks: true }),
  ...mockApiProviders(),
  provideRouter([]),
  { provide: MOCK_LATENCY_MS, useValue: 0 },
];
