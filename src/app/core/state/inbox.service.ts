import { computed, inject, Injectable, InjectionToken } from '@angular/core';
import { ChangeRequest } from '../api/change-requests.api';
import { AuthService } from '../auth/auth.service';
import { I18nService } from '../i18n/i18n.service';
import { DateFormatService } from '../config/date-format.service';
import { NOW } from '../util/clock';
import { Tone } from '../util/tone';
import { ChangeRequestsStore } from './change-requests.store';
import { WorkflowStore } from './workflow.store';

// Origen: specs/001-login/spec.md (FR-012) · tasks.md (T020)
// Origen: specs/003-canales-productos/spec.md (FR-016) · tasks.md (T025)

/**
 * Nombres para mostrar por usuario de red. Vacío contra el backend real (que debería devolver el nombre en cada solicitud);
 * los simuladores lo llenan con sus usuarios (`mock.providers.ts`), así la compilación de producción no lleva datos de demostración.
 */
export const USER_DISPLAY_NAMES = new InjectionToken<Readonly<Record<string, string>>>('USER_DISPLAY_NAMES', {
  providedIn: 'root',
  factory: () => ({}),
});

export type InboxStatus =
  | 'pending' | 'approved' | 'rejected' | 'cancelled' | 'expired'
  | 'editing' | 'review' | 'published';

export const STATUS_TONE: Record<InboxStatus, Tone> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'error',
  cancelled: 'neutral',
  expired: 'orange',
  editing: 'warning',
  review: 'info',
  published: 'success',
};

export interface DueInfo {
  days: number;
  /** Menos de 3 días (o vencida): se resalta. */
  urgent: boolean;
}

export interface InboxLink {
  path: string;
  query?: Record<string, string>;
}

export interface InboxRow {
  kind: 'draft' | 'request';
  /** id de la solicitud (solo kind='request'). */
  id?: string;
  /** Etiqueta del tipo en la tabla (p. ej. 'Sellado', 'Canal'). */
  typeLabel?: string;
  element: string;
  sub: string;
  requester: string;
  date: string;
  /** Fecha de vencimiento "dd/MM/yyyy" ('' si no aplica). */
  dueDate: string;
  due: DueInfo | null;
  status: InboxStatus;
  rejectComment?: string;
  approver?: string;
  canCancel: boolean;
  link: InboxLink;
}

/** Bandeja del usuario: qué puede aprobar y qué solicitó. Alimenta el Inicio y los badges del menú. */
@Injectable({ providedIn: 'root' })
export class InboxService {
  private readonly auth = inject(AuthService);
  private readonly requests = inject(ChangeRequestsStore);
  private readonly dates = inject(DateFormatService);
  private readonly workflow = inject(WorkflowStore);
  private readonly i18n = inject(I18nService);
  private readonly now = inject(NOW);
  private readonly displayNames = inject(USER_DISPLAY_NAMES);

  readonly loading = computed(() => this.requests.loading() || this.workflow.loading());

  readonly approveRows = computed<InboxRow[]>(() => {
    const me = this.auth.me();
    if (!me) return [];
    const flow = this.workflow.flow();
    const rows: InboxRow[] = [];
    const myEdit = !!flow && (flow.editors.includes(me.id) || flow.openedId === me.id);

    if (flow && flow.status === 'review' && !myEdit) {
      rows.push({
        kind: 'draft',
        element: this.i18n.t('dash.draft.name'),
        sub: this.i18n.t('dash.draft.inReview'),
        requester: flow.openedBy,
        date: flow.sentAt || '22/11/2026',
        dueDate: flow.expiresAt,
        due: this.due(flow.expiresAt),
        status: 'review',
        canCancel: false,
        link: { path: '/flows/review' },
      });
    }
    for (const r of this.requests.items()) {
      if (r.status === 'pending' && r.requester !== me.id) rows.push(this.requestRow(r, false));
    }
    return rows;
  });

  readonly mineRows = computed<InboxRow[]>(() => {
    const me = this.auth.me();
    if (!me) return [];
    const flow = this.workflow.flow();
    const rows: InboxRow[] = [];

    if (flow && flow.openedId === me.id && (flow.status === 'editing' || flow.status === 'review')) {
      const editing = flow.status === 'editing';
      rows.push({
        kind: 'draft',
        element: this.i18n.t('dash.draft.name'),
        sub: this.i18n.t(editing && flow.returnComment ? 'dash.draft.returned' : 'dash.draft.rules'),
        requester: me.name,
        date: flow.openedAt,
        dueDate: flow.expiresAt,
        due: this.due(flow.expiresAt),
        status: editing ? 'editing' : 'review',
        canCancel: false,
        link: { path: '/flows/editor' },
      });
    }
    for (const r of this.requests.items()) {
      if (r.requester === me.id) rows.push(this.requestRow(r, true));
    }
    return rows;
  });

  /** Badge del menú "Inicio". */
  readonly pendingCount = computed(() => this.approveRows().length);
  /** Badge del menú "Solicitudes de cambio". */
  readonly openRequestsCount = computed(() => this.requests.items().filter((r) => r.status === 'pending').length);

  refresh(force = false): void {
    this.requests.load(force);
    this.workflow.load(force);
  }

  due(dmy: string): DueInfo | null {
    const days = this.dates.daysUntil(dmy, this.now());
    return Number.isNaN(days) ? null : { days, urgent: days < 3 };
  }

  private requestRow(r: ChangeRequest, mine: boolean): InboxRow {
    const approvedBy = r.approver && r.status === 'approved' ? ` · ${this.i18n.t('dash.approvedBy', { name: r.approver })}` : '';
    return {
      kind: 'request',
      id: r.id,
      typeLabel: r.type,
      element: r.element,
      sub: `${r.id} · ${r.type} · ${r.action}${mine ? approvedBy : ''}`,
      requester: this.displayNames[r.requester] ?? r.requester,
      date: r.date,
      dueDate: r.expiresAt,
      due: r.status === 'pending' ? this.due(r.expiresAt) : null,
      status: r.status,
      rejectComment: r.rejectionReason,
      approver: r.approver,
      canCancel: mine && r.status === 'pending',
      link: { path: '/requests', query: { id: r.id } },
    };
  }
}
