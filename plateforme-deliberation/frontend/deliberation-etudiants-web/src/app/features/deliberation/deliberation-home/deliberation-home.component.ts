import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { DELIBERATION_STEPS, MOCK_DELIBERATIONS } from '../../../core/mocks/mock-workspace.data';
import { AuthService } from '../../../core/services/auth.service';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';

/** Deliberations of the year, one per cohort: passing rule, progress through the 6 steps, current step. */
@Component({
  selector: 'app-deliberation-home',
  imports: [PageHeaderComponent, TranslatePipe],
  templateUrl: './deliberation-home.component.html',
  styleUrl: './deliberation-home.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DeliberationHomeComponent {
  /** The Academic Officer runs the deliberations; the other roles follow them. */
  readonly readOnly = !inject(AuthService).hasAnyRole(['GESTIONNAIRE']);
  readonly rows = MOCK_DELIBERATIONS;
  readonly steps = DELIBERATION_STEPS;

  /** Current step: the first one not done yet (the last one once everything is done). */
  stepOf(done: number): string {
    return this.steps[Math.min(done, this.steps.length - 1)]!;
  }
}
