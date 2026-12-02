import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors } from '@angular/forms';
import { errorMessageKey, readApiError } from '@core/api/api-error';
import { ChangeRequest } from '@core/api/change-requests.api';
import { MasterCode } from '@core/api/channels-products.api';
import { APP_CONFIG } from '@core/config/app-config';
import { I18nService, TPipe } from '@core/i18n';
import { ChangeRequestsStore } from '@core/state/change-requests.store';
import { ChannelsProductsRequests, MasterKind } from '@core/state/channels-products-requests';
import { ChannelsProductsStore } from '@core/state/channels-products.store';
import { UiButton, UiCheckbox, UiFormField, UiIcon, UiInput, UiModalFrame, UiTextarea } from '@shared/ui';

// Origen: specs/003-canales-productos/spec.md (FR-006, FR-007, FR-012) · tasks.md (T019, T033, T037, T038)

/** Código de canal o producto: 1 a 4 dígitos. */
export const CODE_PATTERN = /^[0-9]{1,4}$/;
/** Largo máximo del nombre (`name`, 100 caracteres en el servicio). */
export const NAME_MAX = 100;
/** Largo máximo del comentario para el aprobador. */
export const COMMENT_MAX = 500;

/** Datos del diálogo: `entity` es `null` en el alta y el canal o producto vigente en la edición. */
export interface MasterCodeFormData {
  kind: MasterKind;
  entity: MasterCode | null;
}

/** Campo del servicio (`details[].field`) → control del formulario. */
const FIELD_CONTROL: Record<string, 'code' | 'name'> = { entityKey: 'code', name: 'name' };

/**
 * Alta o edición de un canal o un producto, como el prototipo: un **panel lateral** con el aviso de que no rige hasta que otro aprobador lo apruebe, código
 * (bloqueado al editar), nombre, «Habilitado» y «Comentario para el aprobador». No guarda nada directo: «Crear solicitud de cambio» crea la solicitud y la tabla
 * sigue mostrando lo vigente. El comentario viaja al servicio solo si `features.requestComment` está activo; mientras no, se avisa que no se guarda.
 */
@Component({
  selector: 'app-master-code-form-dialog',
  imports: [ReactiveFormsModule, TPipe, UiModalFrame, UiFormField, UiInput, UiCheckbox, UiTextarea, UiIcon, UiButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './master-code-form-dialog.scss',
  templateUrl: './master-code-form-dialog.html',
})
export class MasterCodeFormDialog {
  protected readonly ref = inject<DialogRef<ChangeRequest>>(DialogRef);
  protected readonly data = inject<MasterCodeFormData>(DIALOG_DATA);
  private readonly requests = inject(ChannelsProductsRequests);
  private readonly lists = inject(ChannelsProductsStore);
  private readonly pending = inject(ChangeRequestsStore);
  private readonly i18n = inject(I18nService);
  /** El servicio ya guarda el comentario (`features.requestComment`); si no, se avisa debajo del campo. */
  protected readonly commentSaved = inject(APP_CONFIG).features.requestComment;

  protected readonly isNew = this.data.entity === null;

  protected readonly form = inject(FormBuilder).nonNullable.group({
    code: [this.data.entity?.code ?? '', [(c: AbstractControl) => this.codeFormat(c), (c: AbstractControl) => this.codeUnique(c)]],
    name: [this.data.entity?.name ?? '', [(c: AbstractControl) => this.nameRules(c)]],
    // Alta: habilitado por defecto; edición: el valor vigente.
    enabled: [this.data.entity?.enabled ?? true],
    comment: ['', [(c: AbstractControl) => this.commentRules(c)]],
  });
  protected readonly saving = signal(false);
  /** Error que no es de un campo: clave de texto, vacío = sin error. */
  protected readonly error = signal('');

  /** Alta: «Nuevo canal»; edición: el elemento («1 Solicitudes Web»), como el prototipo. */
  protected readonly title = computed(() =>
    this.data.entity
      ? this.i18n.t('cp.form.edit', { code: this.data.entity.code, name: this.data.entity.name })
      : this.i18n.t(this.data.kind === 'channel' ? 'cp.form.newChannel' : 'cp.form.newProduct'),
  );

  /** «Ya hay una solicitud pendiente» se muestra como advertencia; los demás errores, como error. */
  protected readonly pendingError = computed(() => this.error() === 'cp.error.pending');

  constructor() {
    // El código no se edita después del alta.
    if (!this.isNew) this.form.controls.code.disable();
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.error.set(''));
  }

  protected save(): void {
    if (this.saving()) return;
    if (this.form.invalid) return void this.form.markAllAsTouched();
    const { code, name, enabled, comment } = this.form.getRawValue();
    this.saving.set(true);
    const request = this.data.entity
      ? this.requests.updateCode(this.data.kind, this.data.entity, name, enabled, comment)
      : this.requests.createCode(this.data.kind, code, name, enabled, comment);
    request.subscribe({
      next: (created) => this.ref.close(created),
      error: (err: unknown) => {
        this.saving.set(false);
        this.showServerError(err);
      },
    });
  }

  private showServerError(err: unknown): void {
    const info = readApiError(err);
    const message = this.i18n.t(errorMessageKey(info));
    const fields = info.status === 400 ? info.fields.map((f) => FIELD_CONTROL[f]).filter(Boolean) : [];
    if (!fields.length) return this.error.set(errorMessageKey(info));
    for (const name of fields) {
      const control = this.form.controls[name];
      control.setErrors({ message });
      control.markAsTouched();
    }
  }

  // ── Validaciones (verbatim de la spec: FR-007) ────────────────────────────────

  private codeFormat(control: AbstractControl): ValidationErrors | null {
    return CODE_PATTERN.test(String(control.value ?? '')) ? null : { message: this.i18n.t('cp.err.code') };
  }

  /** Único en su tabla y sin otra solicitud de alta pendiente con el mismo código. */
  private codeUnique(control: AbstractControl): ValidationErrors | null {
    if (!this.isNew) return null;
    const code = String(control.value ?? '');
    if (!CODE_PATTERN.test(code)) return null;
    const existing = (this.data.kind === 'channel' ? this.lists.channels() : this.lists.products()).some((e) => e.code === code);
    const entityType = this.data.kind === 'channel' ? 'CHANNEL' : 'PRODUCT';
    const pendingCreate = this.pending.pendingOf(entityType, code)?.operation === 'CREATE';
    return existing || pendingCreate ? { message: this.i18n.t('cp.err.codeDuplicate') } : null;
  }

  private commentRules(control: AbstractControl): ValidationErrors | null {
    return String(control.value ?? '').trim().length > COMMENT_MAX ? { message: this.i18n.t('cp.err.commentMax') } : null;
  }

  private nameRules(control: AbstractControl): ValidationErrors | null {
    const name = String(control.value ?? '').trim();
    if (!name) return { message: this.i18n.t('cp.err.required') };
    return name.length > NAME_MAX ? { message: this.i18n.t('cp.err.nameMax') } : null;
  }
}
