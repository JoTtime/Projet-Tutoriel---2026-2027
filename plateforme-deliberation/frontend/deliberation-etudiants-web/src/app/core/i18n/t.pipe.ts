import { Pipe, PipeTransform, inject } from '@angular/core';

import { I18nService, TranslateParams } from './i18n.service';

/** {{ 'login.title' | t }} or {{ 'users.count' | t: { count: 7 } }}. Impure so that a language switch refreshes the view. */
@Pipe({ name: 't', pure: false })
export class TranslatePipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(key: string, params?: TranslateParams): string {
    return this.i18n.t(key, params);
  }
}
