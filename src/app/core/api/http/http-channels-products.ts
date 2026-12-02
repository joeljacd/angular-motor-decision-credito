import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, forkJoin, map, Observable, of } from 'rxjs';
import { APP_CONFIG } from '../../config/app-config';
import { ChannelProduct, ChannelsProductsApi, MasterCode, VersionCounts } from '../channels-products.api';
import { Envelope, Page, readAllPages, unwrap } from './envelope';

// Origen: specs/003-canales-productos/spec.md (FR-001, FR-003) · tasks.md (T008, T030)

/** Auditoría que el servicio agrega a cada fila (`AuditFields` del OpenAPI). */
interface AuditWire {
  rowVersion: number;
  updatedBy: string;
  updatedAt: string;
  createdBy: string;
  createdAt: string;
}
interface MasterCodeWire extends AuditWire {
  code: string;
  name: string;
  active: boolean;
}
interface ChannelProductWire extends AuditWire {
  channelCode: string;
  productCode: string;
  active: boolean;
}

const audit = (w: AuditWire) => ({ rowVersion: w.rowVersion, updatedBy: w.updatedBy, updatedAt: w.updatedAt, createdBy: w.createdBy, createdAt: w.createdAt });

const fromMasterCodeWire = (w: MasterCodeWire): MasterCode => ({ code: w.code, name: w.name, enabled: w.active, ...audit(w) });
const fromChannelProductWire = (w: ChannelProductWire): ChannelProduct => ({ channel: w.channelCode, product: w.productCode, enabled: w.active, ...audit(w) });

/** Los códigos son numéricos de 1 a 4 dígitos: se ordenan como número (`2` antes que `10`). */
const byCode = (a: string, b: string): number => Number(a) - Number(b);

/** Canales, productos y combinaciones desde `{adminApiBaseUrl}` (`/channels`, `/products`, `/channel-products`), con todas sus páginas. */
@Injectable()
export class HttpChannelsProductsApi extends ChannelsProductsApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(APP_CONFIG).adminApiBaseUrl;

  channels(): Observable<MasterCode[]> {
    return this.all<MasterCodeWire>('channels').pipe(map((rows) => rows.map(fromMasterCodeWire).sort((a, b) => byCode(a.code, b.code))));
  }

  products(): Observable<MasterCode[]> {
    return this.all<MasterCodeWire>('products').pipe(map((rows) => rows.map(fromMasterCodeWire).sort((a, b) => byCode(a.code, b.code))));
  }

  channelProducts(): Observable<ChannelProduct[]> {
    return this.all<ChannelProductWire>('channel-products').pipe(
      map((rows) => rows.map(fromChannelProductWire).sort((a, b) => byCode(a.channel, b.channel) || byCode(a.product, b.product))),
    );
  }

  /**
   * Una llamada a `GET /flows/{canal}/{producto}` por combinación (`data.versions`, todas las versiones sin importar su estado), sumadas por canal y por
   * producto. Si **cualquier** llamada falla —por ejemplo `403` si la persona no tiene permiso de Flujos— devuelve `null`: la pantalla muestra «—».
   */
  versionCounts(combos: ChannelProduct[]): Observable<VersionCounts | null> {
    const empty: VersionCounts = { channels: {}, products: {} };
    if (!combos.length) return of(empty);
    return forkJoin(
      combos.map((combo) =>
        this.http
          .get<Envelope<{ versions: unknown[] }>>(`${this.base}/flows/${encodeURIComponent(combo.channel)}/${encodeURIComponent(combo.product)}`)
          .pipe(
            unwrap<{ versions: unknown[] }>(),
            map((list) => ({ combo, count: list.versions.length })),
          ),
      ),
    ).pipe(
      map((rows) => {
        const counts: VersionCounts = { channels: {}, products: {} };
        for (const { combo, count } of rows) {
          counts.channels[combo.channel] = (counts.channels[combo.channel] ?? 0) + count;
          counts.products[combo.product] = (counts.products[combo.product] ?? 0) + count;
        }
        return counts;
      }),
      catchError(() => of(null)),
    );
  }

  private all<T>(resource: string): Observable<T[]> {
    return readAllPages<T>((page, pageSize) =>
      this.http
        .get<Envelope<Page<T>>>(`${this.base}/${resource}`, { params: new HttpParams().set('page', page).set('pageSize', pageSize) })
        .pipe(unwrap<Page<T>>()),
    );
  }
}
