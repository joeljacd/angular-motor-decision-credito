import { inject, Pipe, PipeTransform } from '@angular/core';
import { DateFormatService } from './date-format.service';

// Origen: specs/003-canales-productos/spec.md (FR-016) · tasks.md (T004)

/** `{{ request.requestedAt | appDate }}` → fecha con el formato configurado (`dateFormat`); vacío si no hay fecha. */
@Pipe({ name: 'appDate' })
export class AppDatePipe implements PipeTransform {
  private readonly dates = inject(DateFormatService);
  transform(value: Date | string | null | undefined): string {
    return this.dates.date(value);
  }
}

/** `{{ session.startedAt | appDateTime }}` → fecha con hora y el formato configurado (`dateTimeFormat`). */
@Pipe({ name: 'appDateTime' })
export class AppDateTimePipe implements PipeTransform {
  private readonly dates = inject(DateFormatService);
  transform(value: Date | string | null | undefined): string {
    return this.dates.dateTime(value);
  }
}
