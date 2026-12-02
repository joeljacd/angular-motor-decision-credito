import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ChannelProduct, ChannelsProductsApi, MasterCode, VersionCounts } from '../channels-products.api';
import { CodedEntity } from '../masters.api';
import { MockBase } from './mock-apis';
import { CHANNELS, MATRIX, PRODUCTS } from './mock-masters';

// Origen: specs/003-canales-productos/spec.md (FR-001, FR-004) · tasks.md (T010, T030)

/** Auditoría fija de los datos de demostración (en el servicio real la pone el servicio). */
const AUDIT = {
  rowVersion: 1,
  updatedBy: 'system',
  updatedAt: '2026-11-28T02:19:48.754939+00:00',
  createdBy: 'system',
  createdAt: '2026-11-28T02:19:48.754939+00:00',
};

const toMasterCode = (e: CodedEntity): MasterCode => ({ code: e.code, name: e.name, enabled: e.enabled, ...AUDIT });

/**
 * Combinaciones **existentes** que están deshabilitadas (`off`): una con canal y producto habilitados y otra con un canal deshabilitado.
 * Las que no están en `MATRIX` ni aquí (por ejemplo `1-3`) **no existen** (`none`): habilitarlas es un alta de la combinación.
 */
const DISABLED_COMBOS = ['3-1', '4-1'];

const toCombo = (key: string, enabled: boolean): ChannelProduct => {
  const [channel, product] = key.split('-');
  return { channel, product, enabled, ...AUDIT };
};

const COMBOS: ChannelProduct[] = [...MATRIX.map((key) => toCombo(key, true)), ...DISABLED_COMBOS.map((key) => toCombo(key, false))];

/** Canales, productos y combinaciones simulados, con los tres estados de combinación (`on`, `off` y `none`). Lo vigente no cambia al pedir un cambio. */
@Injectable()
export class MockChannelsProductsApi extends MockBase implements ChannelsProductsApi {
  channels(): Observable<MasterCode[]> {
    return this.respond(() => CHANNELS.map(toMasterCode));
  }

  products(): Observable<MasterCode[]> {
    return this.respond(() => PRODUCTS.map(toMasterCode));
  }

  channelProducts(): Observable<ChannelProduct[]> {
    return this.respond(() => COMBOS);
  }

  /** Los conteos de los datos de demostración (`versions` de cada canal y producto). */
  versionCounts(): Observable<VersionCounts | null> {
    return this.respond(() => ({
      channels: Object.fromEntries(CHANNELS.map((e) => [e.code, e.versions])),
      products: Object.fromEntries(PRODUCTS.map((e) => [e.code, e.versions])),
    }));
  }
}
