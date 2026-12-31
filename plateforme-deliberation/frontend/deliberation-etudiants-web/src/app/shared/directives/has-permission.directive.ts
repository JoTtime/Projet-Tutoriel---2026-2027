import { Directive, Input, TemplateRef, ViewContainerRef, inject } from '@angular/core';
import { Permission } from '../../core/models/permission.model';
import { AuthService } from '../../core/services/auth.service';

/** Shows an element only to who holds one of the permissions: <button *appHasPermission="['MANAGE_USERS']">...</button> */
@Directive({ selector: '[appHasPermission]', standalone: true })
export class HasPermissionDirective {
  private readonly templateRef = inject<TemplateRef<unknown>>(TemplateRef);
  private readonly viewContainer = inject(ViewContainerRef);
  private readonly auth = inject(AuthService);
  private rendered = false;

  @Input({ required: true }) set appHasPermission(permissions: Permission[]) {
    const allowed = this.auth.can(permissions);
    if (allowed && !this.rendered) {
      this.viewContainer.createEmbeddedView(this.templateRef);
      this.rendered = true;
    } else if (!allowed && this.rendered) {
      this.viewContainer.clear();
      this.rendered = false;
    }
  }
}
