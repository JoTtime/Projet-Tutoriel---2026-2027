import { Directive, Input, TemplateRef, ViewContainerRef, inject } from '@angular/core';
import { Role } from '../../core/models/role.model';
import { AuthService } from '../../core/services/auth.service';

/** Shows an element only for the given roles: <button *appHasRole="['ADMIN']">...</button> */
@Directive({ selector: '[appHasRole]', standalone: true })
export class HasRoleDirective {
  private readonly templateRef = inject<TemplateRef<unknown>>(TemplateRef);
  private readonly viewContainer = inject(ViewContainerRef);
  private readonly auth = inject(AuthService);
  private rendered = false;

  @Input({ required: true }) set appHasRole(roles: Role[]) {
    const allowed = this.auth.hasAnyRole(roles);
    if (allowed && !this.rendered) {
      this.viewContainer.createEmbeddedView(this.templateRef);
      this.rendered = true;
    } else if (!allowed && this.rendered) {
      this.viewContainer.clear();
      this.rendered = false;
    }
  }
}
