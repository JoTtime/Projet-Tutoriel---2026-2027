import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ACCESS } from '../../../core/config/access.config';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { AuthService } from '../../../core/services/auth.service';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';

@Component({
    selector: 'app-administration-home',
    imports: [PageHeaderComponent, RouterLink, TranslatePipe],
    templateUrl: './administration-home.component.html',
    styleUrl: './administration-home.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdministrationHomeComponent {
  private readonly auth = inject(AuthService);
  /** The pages of the area that the person may open. */
  readonly links = [
    { path: 'schools', label: 'nav.schools', permissions: ACCESS.schools },
    { path: 'users', label: 'nav.users', permissions: ACCESS.users },
    { path: 'roles', label: 'nav.roles', permissions: ACCESS.roles },
    { path: 'academic-years', label: 'ph.years.title', permissions: ACCESS.referenceData },
    { path: 'programmes', label: 'ph.programmes.title', permissions: ACCESS.referenceData },
    { path: 'teaching-units', label: 'ph.units.title', permissions: ACCESS.referenceData },
    { path: 'passing-rules', label: 'ph.rules.title', permissions: ACCESS.rules }
  ].filter((link) => this.auth.can(link.permissions));
}
