import { Pipe, PipeTransform, inject } from '@angular/core';

import { I18nService } from './i18n.service';

/**
 * Name of a role on screen. Roles are data: their name is shown as the school wrote it. Only the names of the
 * default roles have a translation (keys "role.name.<name>"), used as long as nobody renamed them.
 */
export function roleName(i18n: I18nService, label: string): string {
  const key = `role.name.${label}`;
  const text = i18n.t(key);
  return text === key ? label : text;
}

/** {{ role.label | roleName }}. Impure so that a language switch refreshes the view. */
@Pipe({ name: 'roleName', pure: false })
export class RoleNamePipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(label: string): string {
    return roleName(this.i18n, label);
  }
}
