import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { CodedEntity, CatalogHeader, MastersApi, MastersSnapshot, ParameterSet, RoleMapping } from '../masters.api';
import { MockBase } from './mock-apis';

// Origen: specs/004-acciones/spec.md (FR-001, FR-008) · tasks.md (T007)
// Origen: specs/003-canales-productos/spec.md (FR-001) · tasks.md (T010)

const entity = (code: string, name: string, enabled: boolean, versions: number): CodedEntity => ({ code, name, enabled, versions });

export const CHANNELS = [
  entity('1', 'Solicitudes Web', true, 2), entity('2', 'Agencias', true, 3), entity('3', 'Banca Móvil', true, 0),
  entity('4', 'Call Center', false, 0), entity('5', 'Corresponsales', false, 0), entity('6', 'Fuerza de ventas', true, 1),
];
export const PRODUCTS = [
  entity('1', 'Auto Plan', true, 2), entity('2', 'Consumo', true, 5), entity('3', 'Microcrédito', true, 0),
  entity('4', 'Tarjeta Joven', true, 0), entity('5', 'Hipotecario', false, 0),
];
const CATALOGS: CatalogHeader[] = [
  { code: 'NIVELES_ESTUDIO_ACEPTADOS', name: 'Niveles de estudio aceptados', source: 'manual', items: 5 },
  { code: 'CANTONES_ACEPTADOS', name: 'Cantones aceptados', source: 'file', items: 8 },
  { code: 'ACTIVIDADES_ECONOMICAS', name: 'Actividades económicas financiables', source: 'service', items: 4 },
  { code: 'PROVINCIAS_RIESGO', name: 'Provincias con riesgo elevado', source: 'manual', items: 0 },
];
const ROLES: RoleMapping[] = [
  { code: 'GG-CRED-SOLICITANTES', name: 'Solicitantes de crédito', canRequest: true, canApprove: false, canAudit: false, active: true },
  { code: 'GG-CRED-APROBADORES', name: 'Aprobadores de configuración', canRequest: true, canApprove: true, canAudit: false, active: true },
  { code: 'GG-AUDITORIA-INTERNA', name: 'Auditoría interna', canRequest: false, canApprove: false, canAudit: true, active: true },
  { code: 'GG-CRED-ADMIN-LEGACY', name: 'Administradores (heredado)', canRequest: true, canApprove: true, canAudit: false, active: false },
];
const PARAMETERS: ParameterSet = {
  globals: [
    { code: 'FORMATO_FECHA', value: 'MM/dd/yyyy', description: 'Formato de fechas del request' },
    { code: 'DIAS_VENCIMIENTO', value: '15', description: 'Días sin actividad para vencer solicitudes y borradores' },
    { code: 'TAMANO_MAX_CONFIG', value: '1 MB', description: 'Tamaño máximo de la configuración compilada' },
    { code: 'TIMEOUT_EVALUACION_MS', value: '800', description: 'Tiempo máximo de evaluación por solicitud' },
  ],
  overrides: { '1-1': { TIMEOUT_EVALUACION_MS: '1200' }, '2-2': { FORMATO_FECHA: 'dd/MM/yyyy' } },
  combos: [
    { key: '1-1', label: '1 Solicitudes Web / 1 Auto Plan' },
    { key: '1-2', label: '1 Solicitudes Web / 2 Consumo' },
    { key: '2-1', label: '2 Agencias / 1 Auto Plan' },
    { key: '2-2', label: '2 Agencias / 2 Consumo' },
    { key: '3-2', label: '3 Banca Móvil / 2 Consumo' },
  ],
};
export const MATRIX = ['1-1', '1-2', '2-1', '2-2', '3-2', '6-2'];

@Injectable()
export class MockMastersApi extends MockBase implements MastersApi {
  snapshot(): Observable<MastersSnapshot> {
    return this.respond(() => ({
      channels: CHANNELS, products: PRODUCTS, matrix: MATRIX, catalogs: CATALOGS, roles: ROLES, parameters: PARAMETERS,
    }));
  }
}
