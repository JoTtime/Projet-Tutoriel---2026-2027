import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { DashboardApi } from '../../core/api/dashboard.api';
import { DECISION_STATES } from '../../core/models/decision-state.model';
import { BorderlineFile, DeliberationDashboard } from '../../core/models/dashboard.model';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { CurrentSessionService } from '../../core/services/current-session.service';
import { SchoolContextService } from '../../core/services/school-context.service';
import { SelectedYearService } from '../../core/services/selected-year.service';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { CountUpDirective } from '../../shared/directives/count-up.directive';

const DONUT_RADIUS = 82;
const DONUT_LENGTH = 2 * Math.PI * DONUT_RADIUS;

interface Bar {
  credits: number;
  count: number;
  height: number;
  zone: 'below' | 'margin' | 'met';
}

/** Dashboard of the current deliberation (mock-up "delibero-dashboard-v2"). */
@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, IconComponent, TranslatePipe, CountUpDirective],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DashboardComponent {
  private readonly i18n = inject(I18nService);
  private readonly currentSession = inject(CurrentSessionService);
  private readonly schoolContext = inject(SchoolContextService);
  private readonly yearContext = inject(SelectedYearService);
  private readonly baseData = toSignal(inject(DashboardApi).getCurrent());
  /** Combines real current deliberation session, active school and selected year with dashboard figures. */
  readonly data = computed<DeliberationDashboard | undefined>(() => {
    const base = this.baseData();
    if (!base) {
      return undefined;
    }
    const real = this.currentSession.selected();
    const school = this.schoolContext.currentSchool();
    const year = this.yearContext.selected();
    if (!real) {
      return {
        ...base,
        session: {
          ...base.session,
          schoolName: school?.label ?? base.session.schoolName,
          academicYear: year?.label ?? base.session.academicYear
        }
      };
    }
    const chair = real.chair ? `${real.chair.firstName} ${real.chair.lastName}`.trim() : base.session.chairName;
    const others = this.currentSession
      .sessions()
      .filter((s) => s.id !== real.id)
      .map((s) => ({
        id: s.id,
        title: `${s.classLabel ?? s.programmeLabel}, ${this.i18n.t('delib.level', { n: s.level })}`,
        rule: s.rule?.label ?? s.cycleLabel,
        stepsDone: s.status === 'CLOTUREE' || s.status === 'ARCHIVEE' ? 6 : s.status === 'PRE_DELIBEREE' ? 3 : 1
      }));
    return {
      ...base,
      ruleVersion: real.rule ? `v${real.rule.version}` : base.ruleVersion,
      session: {
        id: real.id,
        tag: this.currentSession.tagOf(real),
        programme: real.classLabel ?? real.programmeLabel,
        level: this.i18n.t('delib.level', { n: real.level }),
        cycle: real.cycleLabel,
        schoolName: school?.label ?? real.schoolCode,
        academicYear: real.academicYearLabel,
        chairName: chair
      },
      otherDeliberations: others.length > 0 ? others.slice(0, 4) : base.otherDeliberations.slice(0, 4)
    };
  });

  readonly totalOtherDeliberations = computed(() => {
    const real = this.currentSession.selected();
    if (!real) {
      return this.baseData()?.otherDeliberations.length ?? 0;
    }
    return Math.max(0, this.currentSession.sessions().length - 1);
  });

  pickOtherSession(id: number): void {
    this.currentSession.select(id);
  }
  readonly toast = signal('');
  private toastTimer?: ReturnType<typeof setTimeout>;

  /** Hero photos, shown one after the other (cross-fade with a slow zoom). */
  readonly slides = ['assets/images/graduation.jpg', 'assets/images/graduation-balcony.jpg', 'assets/images/campus.jpg'];
  readonly slide = signal(0);
  private slideTimer?: ReturnType<typeof setInterval>;

  /** Index of the credit value under the pointer in the chart (-1: none). */
  readonly hover = signal(-1);

  constructor() {
    this.startSlides();
    inject(DestroyRef).onDestroy(() => {
      clearInterval(this.slideTimer);
      clearTimeout(this.toastTimer);
    });
  }

  showSlide(i: number): void {
    this.slide.set(i);
    this.startSlides();
  }

  private startSlides(): void {
    clearInterval(this.slideTimer);
    this.slideTimer = setInterval(() => this.slide.update((i) => (i + 1) % this.slides.length), 6000);
  }

  /** One segment per borderline file: the decided ones are filled. */
  readonly fileSegs = computed(() => Array.from({ length: this.data()?.borderlineCount ?? 0 }, (_, i) => i));

  readonly reviewedPercent = computed(() => {
    const d = this.data();
    return d ? Math.round((d.decisionsMade / d.borderlineCount) * 100) : 0;
  });

  readonly currentStep = computed(() => {
    const d = this.data();
    return d ? d.steps.findIndex((s) => s.status === 'current') + 1 : 0;
  });

  readonly histogramStudents = computed(() => this.data()?.creditHistogram.reduce((a, b) => a + b, 0) ?? 0);

  readonly yMax = computed(() => Math.max(8, Math.ceil(Math.max(...(this.data()?.creditHistogram ?? [0])) / 8) * 8));

  readonly bars = computed<Bar[]>(() => {
    const d = this.data();
    if (!d) {
      return [];
    }
    const { exceptionalThreshold, admissionThreshold } = d.thresholds;
    return d.creditHistogram.map((count, i) => {
      const credits = d.creditAxisStart + i;
      return {
        credits,
        count,
        height: (count / this.yMax()) * 100,
        zone: credits < exceptionalThreshold ? 'below' : credits < admissionThreshold ? 'margin' : 'met'
      };
    });
  });

  /** Smooth curve through the histogram (Catmull-Rom spline), in slot units: one slot per credit value. */
  readonly curve = computed(() => {
    const bars = this.bars();
    const band = this.band();
    const n = bars.length || 1;
    const pts = bars.map((b, i) => [i + 0.5, 100 - b.height] as const);
    if (pts.length === 0) {
      return { w: n, line: '', area: '', bandX: 0, bandW: 0 };
    }
    const all = [[0, pts[0][1]] as const, ...pts, [n, pts[pts.length - 1][1]] as const];
    let line = `M${all[0][0]},${all[0][1].toFixed(2)}`;
    for (let i = 0; i < all.length - 1; i++) {
      const p0 = all[Math.max(0, i - 1)];
      const p1 = all[i];
      const p2 = all[i + 1];
      const p3 = all[Math.min(all.length - 1, i + 2)];
      const c1x = p1[0] + (p2[0] - p0[0]) / 6;
      const c1y = p1[1] + (p2[1] - p0[1]) / 6;
      const c2x = p2[0] - (p3[0] - p1[0]) / 6;
      const c2y = p2[1] - (p3[1] - p1[1]) / 6;
      line += ` C${c1x.toFixed(2)},${c1y.toFixed(2)} ${c2x.toFixed(2)},${c2y.toFixed(2)} ${p2[0]},${p2[1].toFixed(2)}`;
    }
    return { w: n, line, area: `${line} L${n},100 L0,100 Z`, bandX: band.start, bandW: band.size };
  });

  /** Position of the jury margin band, in bar slots (aligned on the flex bars). */
  readonly band = computed(() => {
    const d = this.data();
    if (!d) {
      return { start: 0, size: 0, total: 1 };
    }
    return {
      start: d.thresholds.exceptionalThreshold - d.creditAxisStart,
      size: d.thresholds.admissionThreshold - d.thresholds.exceptionalThreshold,
      total: d.creditHistogram.length
    };
  });

  readonly axis = computed(() => {
    const d = this.data();
    if (!d) {
      return [];
    }
    const labels: number[] = [];
    for (let k = d.creditAxisStart; k <= d.thresholds.annualCredits; k += 3) {
      labels.push(k);
    }
    return labels;
  });

  readonly outcomes = computed(() => {
    const d = this.data();
    if (!d) {
      return [];
    }
    let offset = 0;
    return d.proposedOutcomes.map((o) => {
      const length = (o.count / d.totalStudents) * DONUT_LENGTH;
      const segment = {
        ...o,
        info: DECISION_STATES[o.state],
        percent: Math.round((o.count / d.totalStudents) * 100),
        dash: `${length.toFixed(1)} ${DONUT_LENGTH.toFixed(1)}`,
        offset: (-offset).toFixed(1)
      };
      offset += length;
      return segment;
    });
  });

  readonly segments = [0, 1, 2, 3, 4, 5];

  gap(d: DeliberationDashboard, f: BorderlineFile): number {
    return d.thresholds.admissionThreshold - f.annualCredits;
  }

  /** Position of the student on the small 42–45 scale of the table (same formula as the mock-up). */
  position(d: DeliberationDashboard, f: BorderlineFile): number {
    return 37 + (f.annualCredits - d.thresholds.exceptionalThreshold) * 10;
  }

  initials(name: string): string {
    return name
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0])
      .join('');
  }

  showToast(key: string): void {
    this.toast.set(this.i18n.t(key));
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(''), 2600);
  }
}
