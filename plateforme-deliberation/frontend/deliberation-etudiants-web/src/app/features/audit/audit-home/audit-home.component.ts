import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';

import { AUDIT_EVENTS } from '../../../core/api/role-dashboard.api';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';

/** Audit log (F15), read only: who did what, on what, when and why. Amber marks the changes to look at. */
@Component({
  selector: 'app-audit-home',
  imports: [PageHeaderComponent, IconComponent, TranslatePipe],
  templateUrl: './audit-home.component.html',
  styleUrl: './audit-home.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AuditHomeComponent {
  readonly i18n = inject(I18nService);
  /** '' means every action. */
  readonly actions = ['', ...new Set(AUDIT_EVENTS.map((e) => e.action))];
  readonly action = signal('');
  readonly events = computed(() => AUDIT_EVENTS.filter((e) => !this.action() || e.action === this.action()));
  readonly toast = signal('');
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  count(action: string): number {
    return AUDIT_EVENTS.filter((e) => !action || e.action === action).length;
  }

  exportLog(): void {
    this.toast.set(this.i18n.t('audit.mock'));
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.toast.set(''), 3000);
  }
}
