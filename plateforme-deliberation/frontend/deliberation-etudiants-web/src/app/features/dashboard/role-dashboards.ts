import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { RoleDashboardApi } from '../../core/api/role-dashboard.api';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { AuditEvent } from '../../core/models/role-dashboard.model';
import { ROLE_KEYS, Role } from '../../core/models/role.model';
import { AuthService } from '../../core/services/auth.service';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { CountUpDirective } from '../../shared/directives/count-up.directive';
import { smoothPath } from '../../shared/utils/smooth-path';
import { DashboardComponent } from './dashboard.component';

const ROLE_COLORS: Record<Role, string> = {
  ADMIN: 'var(--navy)',
  GESTIONNAIRE: 'var(--blue)',
  JURY: 'var(--teal)',
  PRESIDENT: 'var(--amber)',
  AUDITEUR: 'var(--red)'
};
const RING = 2 * Math.PI * 54;

const ACTION_ICONS: Record<string, string | undefined> = {
  'audit.action.decision': 'gavel',
  'audit.action.decisionChanged': 'repeat',
  'audit.action.markCorrection': 'edit',
  'audit.action.parameters': 'sliders',
  'audit.action.rule': 'layers',
  'audit.action.import': 'up',
  'audit.action.user': 'uplus'
};

/** "2 h ago", "yesterday", "3 days ago". */
function ago(iso: string, i18n: I18nService): string {
  const h = (Date.now() - new Date(iso).getTime()) / 3_600_000;
  if (h < 1) {
    return i18n.t('time.minutes', { n: Math.max(1, Math.round(h * 60)) });
  }
  if (h < 24) {
    return i18n.t('time.hours', { n: Math.round(h) });
  }
  const d = Math.round(h / 24);
  return d === 1 ? i18n.t('time.yesterday') : i18n.t('time.days', { n: d });
}

/** Administrator: accounts, configuration of the schools, recent changes. */
@Component({
  selector: 'app-admin-dashboard',
  imports: [RouterLink, IconComponent, TranslatePipe, CountUpDirective],
  templateUrl: './admin-dashboard.html',
  styleUrl: './role-dashboards.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminDashboardComponent {
  private readonly i18n = inject(I18nService);
  readonly data = toSignal(inject(RoleDashboardApi).admin());
  readonly icons = ACTION_ICONS;

  readonly roles = computed(() => {
    const d = this.data();
    if (!d) {
      return [];
    }
    const total = d.usersByRole.reduce((a, r) => a + r.count, 0) || 1;
    let offset = 0;
    return d.usersByRole.map((r, i) => {
      const len = (r.count / total) * RING;
      const seg = { ...r, key: ROLE_KEYS[r.role], color: ROLE_COLORS[r.role], dash: `${len.toFixed(1)} ${RING.toFixed(1)}`, offset: (-offset).toFixed(1), i };
      offset += len;
      return seg;
    });
  });

  readonly setupDone = computed(() => this.data()?.setup.filter((s) => s.done).length ?? 0);
  readonly setupPercent = computed(() => {
    const d = this.data();
    return d && d.setup.length > 0 ? Math.round((this.setupDone() / d.setup.length) * 100) : 0;
  });

  ago(e: AuditEvent): string {
    return ago(e.at, this.i18n);
  }
}

/** Auditor: what happened in the last 30 days, who did it, and the sensitive changes. */
@Component({
  selector: 'app-audit-dashboard',
  imports: [RouterLink, IconComponent, TranslatePipe, CountUpDirective],
  templateUrl: './audit-dashboard.html',
  styleUrl: './role-dashboards.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AuditDashboardComponent {
  private readonly i18n = inject(I18nService);
  readonly data = toSignal(inject(RoleDashboardApi).audit());
  readonly icons = ACTION_ICONS;
  readonly hover = signal(-1);

  readonly chart = computed(() => {
    const d = this.data();
    if (!d) {
      return { line: '', area: '', max: 1, n: 1, spark: '', sparkArea: '' };
    }
    const max = Math.ceil(Math.max(...d.perDay) / 10) * 10;
    const n = d.perDay.length;
    const pts = d.perDay.map((v, i) => [i + 0.5, 100 - (v / max) * 92] as const);
    return {
      max,
      n,
      line: smoothPath(pts),
      area: smoothPath(pts, true, 100),
      spark: smoothPath(pts),
      sparkArea: smoothPath(pts, true, 100)
    };
  });

  readonly byActionMax = computed(() => Math.max(1, ...(this.data()?.byAction.map((a) => a.count) ?? [1])));

  dayLabel(i: number): string {
    const n = this.data()?.perDay.length ?? 0;
    const d = new Date(Date.now() - (n - 1 - i) * 86_400_000);
    return d.toLocaleDateString(this.i18n.lang() === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'short' });
  }

  ago(e: AuditEvent): string {
    return ago(e.at, this.i18n);
  }
}

/** Home of the web app: each role gets its own dashboard. */
@Component({
  selector: 'app-home',
  imports: [DashboardComponent, AdminDashboardComponent, AuditDashboardComponent],
  template: `
    @switch (role) {
      @case ('ADMIN') {
        <app-admin-dashboard />
      }
      @case ('AUDITEUR') {
        <app-audit-dashboard />
      }
      @default {
        <app-dashboard />
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HomeComponent {
  readonly role = inject(AuthService).getMainRole();
}
