import { ActionColor, ActionMaster, ActionUsage } from '../actions.api';
import { MockDb } from './mock-db';

// Origen: specs/004-acciones/spec.md (FR-001, FR-008) · tasks.md (T007)

/** Auditoría fija de los datos de demostración (en el servicio real la pone el servicio). */
const AUDIT = {
  rowVersion: 1,
  updatedBy: 'system',
  updatedAt: '2026-11-28T02:19:48.754939+00:00',
  createdBy: 'system',
  createdAt: '2026-11-28T02:19:48.754939+00:00',
};

const action = (code: string, name: string, severity: number, color: ActionColor, stops: boolean, active: boolean): ActionMaster => ({
  code, name, severity, color, stops, active, ...AUDIT,
});

/** Las acciones del prototipo: una inactiva (`M`) y varias que detienen la evaluación. */
export const ACTIONS: ActionMaster[] = [
  action('C', 'COBIS', 10, 'green', false, true),
  action('E', 'ECA', 20, 'yellow', false, true),
  action('B', 'SOLICITUD BLOQUEADA', 30, 'red', true, true),
  action('R', 'RECHAZO TOTAL', 40, 'red', true, true),
  action('M', 'REVISIÓN MANUAL', 50, 'gray', false, false),
];

const RESULTS = { pass: 'PASS', fail: 'FAIL', missing: 'MISSING' } as const;

/**
 * Dónde se usa una acción en el borrador vigente de la demostración (canal 1 / producto 1, versión 1 en borrador): una fila por política y salida.
 * Es lo que el servicio real calcula para `GET /actions/{code}/usage` y para la regla `BA-CRE-4302`.
 */
export function actionUsage(db: MockDb, code: string): ActionUsage[] {
  const usage: ActionUsage[] = [];
  for (const category of db.flowDraft.categories) {
    for (const policy of category.policies) {
      for (const key of ['pass', 'fail', 'missing'] as const) {
        if (policy.results[key].action === code) {
          usage.push({ policyCode: policy.code, result: RESULTS[key], channelCode: '1', productCode: '1', flowVersion: 1, flowStatus: 'DRAFT' });
        }
      }
    }
  }
  return usage;
}
