import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors } from '@angular/forms';
import { ACTION_COLORS, ActionColor, ActionMaster } from '@core/api/actions.api';
import { errorMessageKey, IN_USE, readApiError } from '@core/api/api-error';
import { ChangeRequest } from '@core/api/change-requests.api';
import { APP_CONFIG } from '@core/config/app-config';
import { I18nService, TPipe } from '@core/i18n';
import { ActionInUseError, ActionsRequests } from '@core/state/actions-requests';
import { ActionsStore } from '@core/state/actions.store';
import { ChangeRequestsStore } from '@core/state/change-requests.store';
import { ModalService, UiButton, UiCheckbox, UiFormField, UiIcon, UiInput, UiModalFrame, UiOption, UiSelect, UiTextarea } from '@shared/ui';
import { ActionUsageData, ActionUsageDialog } from './action-usage-dialog';

// Origen: specs/004-acciones/spec.md (FR-005, FR-007, FR-008, FR-013) · tasks.md (T014)

/** Código de acción: 1 a 5 caracteres, letras mayúsculas o dígitos (reglas del servicio). */
export const CODE_PATTERN = /^[A-Z0-9]{1,5}$/;
/** Largo máximo del nombre (`name`, 100 caracteres en el servicio). */
export const NAME_MAX = 100;
/** Severidad: entero de 1 a 32 767 (reglas del servicio). */
export const SEVERITY_MAX = 32767;
/** Largo máximo del comentario para el aprobador. */
export const COMMENT_MAX = 500;

/** Datos del diálogo: `action` es `null` en el alta y la acción vigente en la edición. */
export interface ActionFormData {
  action: ActionMaster | null;
}

/** Campo del servicio (`details[].field`) → control del formulario. */
const FIELD_CONTROL: Record<string, 'code' | 'name' | 'severity'> = { entityKey: 'code', name: 'name', severity: 'severity' };

/**
 * Alta o edición de una acción, como el prototipo: un **panel lateral** con el aviso de que no rige hasta que otro aprobador lo apruebe, código (bloqueado al
 * editar), nombre, severidad, color, «Detiene la evaluación», «Activa» y «Comentario para el aprobador». No guarda nada directo: «Crear solicitud de cambio»
 * crea la solicitud y la tabla sigue mostrando lo vigente. Si se quita «Activa» de una acción en uso, o el servicio rechaza por uso, el panel abre el aviso
 * con la lista de políticas y no se cierra.
 */
@Component({
  selector: 'app-action-form-dialog',
  imports: [ReactiveFormsModule, TPipe, UiModalFrame, UiFormField, UiInput, UiSelect, UiCheckbox, UiTextarea, UiIcon, UiButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './action-form-dialog.scss',
  templateUrl: './action-form-dialog.html',
})
export class ActionFormDialog {
  protected readonly ref = inject<DialogRef<ChangeRequest>>(DialogRef);
  protected readonly data = inject<ActionFormData>(DIALOG_DATA);
  private readonly requests = inject(ActionsRequests);
  private readonly lists = inject(ActionsStore);
  private readonly pending = inject(ChangeRequestsStore);
  private readonly modal = inject(ModalService);
  private readonly i18n = inject(I18nService);
  /** El servicio ya guarda el comentario (`features.requestComment`); si no, se avisa debajo del campo. */
  protected readonly commentSaved = inject(APP_CONFIG).features.requestComment;

  protected readonly isNew = this.data.action === null;

  protected readonly colorOptions = computed<UiOption<ActionColor>[]>(() => ACTION_COLORS.map((c) => ({ value: c, label: this.i18n.t(`act.color.${c}`) })));

  protected readonly form = inject(FormBuilder).nonNullable.group({
    code: [this.data.action?.code ?? '', [(c: AbstractControl) => this.codeRules(c)]],
    name: [this.data.action?.name ?? '', [(c: AbstractControl) => this.nameRules(c)]],
    severity: [this.data.action ? String(this.data.action.severity) : '', [(c: AbstractControl) => this.severityRules(c)]],
    color: [(this.data.action?.color ?? 'gray') as ActionColor],
    stops: [this.data.action?.stops ?? false],
    // Alta: activa por defecto; edición: el valor vigente (una inactiva se reactiva marcándola).
    active: [this.data.action?.active ?? true],
    comment: ['', [(c: AbstractControl) => this.commentRules(c)]],
  });
  protected readonly saving = signal(false);
  /** Error que no es de un campo: clave de texto, vacío = sin error. */
  protected readonly error = signal('');

  /** Alta: «Nueva acción»; edición: el elemento («C · COBIS»), como el prototipo. */
  protected readonly title = computed(() =>
    this.data.action ? this.i18n.t('act.form.edit', { code: this.data.action.code, name: this.data.action.name }) : this.i18n.t('act.form.new'),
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
    const { code, name, severity, color, stops, active, comment } = this.form.getRawValue();
    const value = { name, severity: Number(severity), color, stops, active };
    this.saving.set(true);
    const request = this.data.action ? this.requests.updateAction(this.data.action, value, comment) : this.requests.createAction(code, value, comment);
    request.subscribe({
      next: (created) => this.ref.close(created),
      error: (err: unknown) => {
        this.saving.set(false);
        this.showServerError(err);
      },
    });
  }

  private showServerError(err: unknown): void {
    if (err instanceof ActionInUseError) return this.showUsage({ usage: err.usage });
    const info = readApiError(err);
    if (info.code === IN_USE) return this.showUsage({ policies: info.policies });
    const message = this.i18n.t(errorMessageKey(info));
    const fields = info.status === 400 ? info.fields.map((f) => FIELD_CONTROL[f]).filter(Boolean) : [];
    if (!fields.length) return this.error.set(errorMessageKey(info));
    for (const name of fields) {
      const control = this.form.controls[name];
      control.setErrors({ message });
      control.markAsTouched();
    }
  }

  /** La acción está en uso: el aviso con dónde se usa; el panel sigue abierto para que la persona decida qué hacer. */
  private showUsage(where: Pick<ActionUsageData, 'usage' | 'policies'>): void {
    const action = this.data.action;
    if (!action) return;
    this.modal.open<ActionUsageDialog, boolean, ActionUsageData>(ActionUsageDialog, { data: { mode: 'blocked', code: action.code, name: action.name, ...where } });
  }

  // ── Validaciones (verbatim de la spec: FR-005) ────────────────────────────────

  private codeRules(control: AbstractControl): ValidationErrors | null {
    const code = String(control.value ?? '');
    if (!CODE_PATTERN.test(code)) return { message: this.i18n.t('act.err.code') };
    if (!this.isNew) return null;
    // Único en su tabla y sin otra solicitud de alta pendiente con el mismo código.
    const taken = !!this.lists.byCode(code) || this.pending.pendingOf('ACTION', code)?.operation === 'CREATE';
    return taken ? { message: this.i18n.t('act.err.codeDuplicate') } : null;
  }

  private nameRules(control: AbstractControl): ValidationErrors | null {
    const name = String(control.value ?? '').trim();
    if (!name) return { message: this.i18n.t('act.err.required') };
    return name.length > NAME_MAX ? { message: this.i18n.t('act.err.nameLong') } : null;
  }

  /** Entero de 1 a 32 767 y no usada por otra acción. */
  private severityRules(control: AbstractControl): ValidationErrors | null {
    const text = String(control.value ?? '').trim();
    const value = Number(text);
    if (!/^\d{1,5}$/.test(text) || value < 1 || value > SEVERITY_MAX) return { message: this.i18n.t('act.err.severity') };
    const owner = this.lists.severityOwner(value, this.data.action?.code);
    return owner ? { message: this.i18n.t('act.err.severityTaken', { n: value, code: owner.code }) } : null;
  }

  private commentRules(control: AbstractControl): ValidationErrors | null {
    return String(control.value ?? '').trim().length > COMMENT_MAX ? { message: this.i18n.t('act.err.commentMax') } : null;
  }
}
