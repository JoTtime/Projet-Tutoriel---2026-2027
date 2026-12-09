import { Pipe, PipeTransform, inject } from '@angular/core';

import { I18nService } from '../../core/i18n/i18n.service';

/** {{ 45 | credits: 60 }} -> "45 / 60 credits" (or "crédits" in French). */
@Pipe({ name: 'credits', pure: false })
export class CreditsPipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(value: number, total?: number): string {
    return total === undefined
      ? this.i18n.t('common.credits', { value })
      : this.i18n.t('common.creditsOf', { value, total });
  }
}
