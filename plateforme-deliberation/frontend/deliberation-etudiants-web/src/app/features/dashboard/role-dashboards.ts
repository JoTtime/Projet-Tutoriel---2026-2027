import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { map, of, switchMap } from 'rxjs';
import { RouterLink } from '@angular/router';

import { RoleDashboardApi } from '../../core/api/role-dashboard.api';
import { ACCESS } from '../../core/config/access.config';
import { I18nService } from '../../core/i18n/i18n.service';
import { roleName } from '../../core/i18n/role-name.pipe';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { AuditEvent } from '../../core/models/role-dashboard.model';
import { AuthService } from '../../core/services/auth.service';
import { SelectedYearService } from '../../core/services/selected-year.service';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { CountUpDirective } from '../../shared/directives/count-up.directive';
import { smoothPath } from '../../shared/utils/smooth-path';
import { BasicHomeComponent } from './basic-home.component';
import { DashboardComponent } from './dashboard.component';

/** Colour of the default roles; the roles created by the schools share one colour. */
const ROLE_COLORS: Record<string, string | undefined> = {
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
  'audit.action.user': 'uplus',
  'audit.act.CREATE': 'uplus',
  'audit.act.UPDATE': 'edit',
  'audit.act.DELETE': 'warn',
  'audit.act.DEACTIVATE': 'warn',
  'audit.act.ACTIVATE': 'ok',
  'audit.act.IMPORT': 'up',
  'audit.act.OPEN': 'gavel',
  'audit.act.CLOSE': 'lock',
  'audit.act.REOPEN': 'repeat',
  'audit.act.UPDATE_JURY': 'users',
  'audit.act.LOGIN': 'key',
  'audit.act.LOGOUT': 'out',
  'audit.act.LOGIN_FAILED': 'warn',
  'audit.act.ACCOUNT_LOCKED': 'lock',
  'audit.act.PASSWORD_RESET': 'lock',
  'audit.act.SECURITY_VIOLATION': 'shield'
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
  /** The academic years page, or no link for who may not open it. */
  readonly yearsLink = inject(AuthService).can(ACCESS.referenceData) ? '/administration/academic-years' : null;
  private readonly yearContext = inject(SelectedYearService);
  /** The academic years (PB-10), the most recent first; null until read. */
  readonly years = this.yearContext.years;
  /** The year chosen in the header (the open year by default): the year figures below follow it. */
  readonly year = this.yearContext.selected;
  readonly older = this.yearContext.older;
  readonly newer = this.yearContext.newer;
  /** The year whose figures are shown: they stay on screen while the next chosen year loads, then move to it. */
  private readonly loaded = toSignal(
    toObservable(computed(() => this.year()?.id ?? null)).pipe(
      switchMap((id) => (id === null ? of({ id, content: null }) : this.yearContext.contentOf(id).pipe(map((content) => ({ id, content })))))
    )
  );
  /** What is shown: undefined before the first year is read, null when it cannot be read. */
  readonly content = computed(() => this.loaded()?.content);
  /** Another year is chosen and its figures are on their way. */
  readonly loadingYear = computed(() => {
    const loaded = this.loaded();
    return loaded !== undefined && loaded.id !== (this.year()?.id ?? null);
  });

  /** The year tile: the open year says where it stands today; another year says its status and period. */
  readonly yearTile = computed(() => {
    const y = this.year();
    if (!y) {
      return null;
    }
    const date = (iso: string) => this.i18n.date(`${iso}T00:00:00`);
    if (y.status !== 'OUVERTE') {
      return { label: y.label, status: y.status, context: this.i18n.t(`admin.year.state.${y.status}`, { start: date(y.start), end: date(y.end) }) };
    }
    const today = new Date().toISOString().slice(0, 10);
    const semester = y.semesters.find((s) => s.start && s.end && today >= s.start && today <= s.end);
    const context = semester
      ? this.i18n.t('admin.year.semester', { semester: semester.label, end: date(semester.end!) })
      : today > y.end
        ? this.i18n.t('admin.year.ended', { date: date(y.end) })
        : this.i18n.t('admin.year.period', { start: date(y.start), end: date(y.end) });
    return { label: y.label, status: y.status, context };
  });

  /** Period of the chosen year, for the head of its figures. */
  readonly yearPeriod = computed(() => {
    const y = this.year();
    const date = (iso: string) => this.i18n.date(`${iso}T00:00:00`);
    return y ? this.i18n.t('years.period', { start: date(y.start), end: date(y.end) }) : '';
  });

  /** Enrolments of the chosen year by school, as bars (school name from the dashboard, else its code). */
  readonly bySchool = computed(() => {
    const names = new Map((this.data()?.schools ?? []).map((s) => [s.code, s.name]));
    return this.bars(Object.entries(this.content()?.bySchool ?? {}).map(([code, count]) => ({ label: code, title: names.get(code) ?? code, count })));
  });

  /** Enrolments of the chosen year by level. */
  readonly byLevel = computed(() =>
    this.bars(
      Object.entries(this.content()?.byLevel ?? {}).map(([level, count]) => {
        const label = this.i18n.t('admin.yv.level', { n: level });
        return { label, title: label, count };
      })
    )
  );

  /** Deliberations of the chosen year by status. */
  readonly deliberations = computed(() => Object.entries(this.content()?.deliberations ?? {}).map(([status, count]) => ({ status, count })));

  select(id: number): void {
    this.yearContext.select(id);
  }

  /** Name of a deliberation status, or its code when it has no translation yet. */
  delibLabel(status: string): string {
    const key = `years.delib.${status}`;
    const text = this.i18n.t(key);
    return text === key ? status : text;
  }

  readonly locale = computed(() => this.i18n.locale());

  formatCount(n: number): string {
    return n.toLocaleString(this.i18n.locale());
  }

  private bars(rows: { label: string; title: string; count: number }[]) {
    const max = Math.max(1, ...rows.map((r) => r.count));
    const total = rows.reduce((a, r) => a + r.count, 0) || 1;
    return rows.map((r) => ({ ...r, width: (r.count / max) * 100, share: Math.round((r.count / total) * 100) }));
  }

  readonly roles = computed(() => {
    const d = this.data();
    if (!d) {
      return [];
    }
    const total = d.usersByRole.reduce((a, r) => a + r.count, 0) || 1;
    let offset = 0;
    return d.usersByRole.map((r, i) => {
      const len = (r.count / total) * RING;
      const seg = { ...r, name: roleName(this.i18n, r.label), color: ROLE_COLORS[r.role] ?? 'var(--muted)', dash: `${len.toFixed(1)} ${RING.toFixed(1)}`, offset: (-offset).toFixed(1), i };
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
    if (!d || d.perDay.length === 0) {
      return {
        line: '',
        area: '',
        max: 10,
        mid: 5,
        n: 1,
        spark: '',
        sparkArea: '',
        peakCount: 0,
        peakIndex: -1,
        activeDays: 0,
        last7: 0
      };
    }
    const max = Math.max(10, Math.ceil(Math.max(...d.perDay) / 10) * 10);
    const n = d.perDay.length;
    const pts = d.perDay.map((v, i) => [i + 0.5, 100 - (v / max) * 90] as const);
    let peakCount = 0;
    let peakIndex = -1;
    let activeDays = 0;
    d.perDay.forEach((v, i) => {
      if (v > 0) {
        activeDays++;
      }
      if (v > peakCount) {
        peakCount = v;
        peakIndex = i;
      }
    });
    const last7 = d.perDay.slice(-7).reduce((sum, v) => sum + v, 0);
    return {
      max,
      mid: Math.round(max / 2),
      n,
      line: smoothPath(pts),
      area: smoothPath(pts, true, 100),
      spark: smoothPath(pts),
      sparkArea: smoothPath(pts, true, 100),
      peakCount,
      peakIndex,
      activeDays,
      last7
    };
  });

  actionLabel(key: string): string {
    const translated = this.i18n.t(key);
    return translated === key ? key.replace(/^audit\.act\./, '') : translated;
  }

  objectLabel(raw: string): string {
    const sep = raw.indexOf(' · ');
    const head = sep >= 0 ? raw.slice(0, sep) : raw;
    const hash = head.indexOf(' #');
    const entity = hash >= 0 ? head.slice(0, hash) : head;
    const key = `audit.ent.${entity}`;
    const translated = this.i18n.t(key);
    if (translated === key) {
      return raw;
    }
    return translated + raw.slice(entity.length);
  }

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

/** Home of the web app: the dashboard follows what the person may do (AuthService.getHome). */
@Component({
  selector: 'app-home',
  imports: [DashboardComponent, AdminDashboardComponent, AuditDashboardComponent, BasicHomeComponent],
  template: `
    @switch (home) {
      @case ('administration') {
        <app-admin-dashboard />
      }
      @case ('audit') {
        <app-audit-dashboard />
      }
      @case ('academic') {
        <app-dashboard />
      }
      @default {
        <app-basic-home />
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HomeComponent {
  readonly home = inject(AuthService).getHome();
}
