import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ActionsSection } from './actions/actions-section';
import { CatalogsSection } from './catalogs-section';
import { ChannelsProductsSection } from './channels-products/channels-products-section';
import { ParametersSection } from './parameters-section';
import { RolesSection } from './roles-section';

// Origen: specs/004-acciones/spec.md (FR-001, FR-013) · tasks.md (T013)
// Origen: specs/003-canales-productos/spec.md (FR-002, FR-014) · tasks.md (T018)

/**
 * Un solo componente de ruta para las 5 secciones de Maestros; la sección llega por `data.section`
 * (ver app.routes.ts) y cambia sin recargar el menú.
 */
@Component({
  selector: 'app-masters-page',
  imports: [ChannelsProductsSection, ActionsSection, ParametersSection, CatalogsSection, RolesSection],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (section()) {
      @case ('actions') { <app-actions-section /> }
      @case ('parameters') { <app-parameters-section /> }
      @case ('catalogs') { <app-catalogs-section /> }
      @case ('roles') { <app-roles-section /> }
      @default { <app-channels-products-section /> }
    }
  `,
})
export class MastersPage {
  /** canales | acciones | parametros | catalogos | roles */
  readonly section = input('channels');
}
