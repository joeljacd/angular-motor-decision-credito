import { DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { AuthService } from '@core/auth';
import { APP_CONFIG } from '@core/config/app-config';
import { DateFormatService } from '@core/config/date-format.service';
import { I18nService } from '@core/i18n';
import { RolesLabelPipe } from '@shared/pipes/roles-label.pipe';
import { UiButton, UiIcon, UiModalFrame } from '@shared/ui';

// Origen: specs/003-canales-productos/spec.md (FR-014, FR-016) · tasks.md (T023)

/**
 * Información de la persona con sesión: usuario de red, perfil, capacidades, correo, cargo, ambiente e inicio de sesión. El inicio de sesión se muestra
 * con el formato de fecha del portal (parámetro `dateTimeFormat`), no con el del navegador.
 */
@Component({
  selector: 'app-user-info-dialog',
  imports: [UiModalFrame, UiButton, UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [RolesLabelPipe],
  styleUrl: './user-info-dialog.scss',
  templateUrl: './user-info-dialog.html',
})
export class UserInfoDialog {
  protected readonly i18n = inject(I18nService);
  protected readonly ref = inject(DialogRef);
  private readonly auth = inject(AuthService);
  private readonly config = inject(APP_CONFIG);
  private readonly roles = inject(RolesLabelPipe);
  private readonly dates = inject(DateFormatService);

  protected readonly me = this.auth.me;
  protected readonly rows = computed(() => {
    const m = this.me();
    if (!m) return [];
    const t = (k: string) => this.i18n.t(k);
    return [
      { k: t('me.adUser'), v: `${this.config.adDomain}\\${m.id}` },
      { k: t('me.profile'), v: m.profile },
      { k: t('me.capabilities'), v: this.roles.transform(m.roles) },
      { k: t('me.email'), v: m.email },
      { k: t('me.position'), v: m.jobTitle },
      { k: t('me.environment'), v: this.config.environmentLabel },
      { k: t('me.sessionStart'), v: this.dates.dateTime(this.auth.session()?.startedAt ?? new Date()) },
    ];
  });
}
