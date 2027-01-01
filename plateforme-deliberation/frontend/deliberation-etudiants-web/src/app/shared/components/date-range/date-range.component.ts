import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild
} from '@angular/core';
import { DOCUMENT } from '@angular/common';

import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { PortalDirective } from '../../directives/portal.directive';
import { IconComponent } from '../icon/icon.component';

export interface DateRangeValue {
  /** Local ISO date YYYY-MM-DD, or '' when unset. */
  from: string;
  /** Local ISO date YYYY-MM-DD, or '' when unset. */
  to: string;
}

interface CalendarDay {
  iso: string;
  day: number;
  inMonth: boolean;
  isToday: boolean;
}

/**
 * Interactive portaled calendar grid for picking a date range.
 * Supports BOTH drag-to-select (press day 21, drag across to day 30, release)
 * AND two-click selection (click start day, hover to preview, click end day),
 * plus quick presets (Today, Last 7 days, Last 30 days, This month).
 */
@Component({
  selector: 'app-date-range',
  imports: [IconComponent, TranslatePipe, PortalDirective],
  templateUrl: './date-range.component.html',
  styleUrl: './date-range.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DateRangeComponent {
  readonly from = input('');
  readonly to = input('');
  readonly placeholder = input('');
  readonly rangeChange = output<DateRangeValue>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly doc = inject(DOCUMENT);
  readonly i18n = inject(I18nService);
  private readonly panelEl = viewChild<ElementRef<HTMLElement>>('panelEl');

  readonly open = signal(false);
  readonly panelStyle = signal<Record<string, string>>({});

  /** Currently displayed month (year + 0-indexed month). */
  readonly viewYear = signal(new Date().getFullYear());
  readonly viewMonth = signal(new Date().getMonth());

  /** First clicked/pressed date while actively selecting a range. */
  readonly anchor = signal<string | null>(null);
  /** Currently hovered date while dragging or picking the second endpoint. */
  readonly hovered = signal<string | null>(null);
  /** True while the mouse button is held down after pressing a day cell. */
  readonly dragging = signal(false);

  private readonly todayIso = toIsoDate(new Date());

  /** Effective [start, end] range shown highlighted in the calendar grid. */
  readonly previewRange = computed<{ start: string; end: string }>(() => {
    const a = this.anchor();
    const h = this.hovered();
    if (a) {
      const b = h ?? a;
      return a <= b ? { start: a, end: b } : { start: b, end: a };
    }
    const f = this.from();
    const t = this.to();
    if (f && t) {
      return f <= t ? { start: f, end: t } : { start: t, end: f };
    }
    if (f) {
      return { start: f, end: f };
    }
    if (t) {
      return { start: t, end: t };
    }
    return { start: '', end: '' };
  });

  readonly hasValue = computed(() => !!(this.from() || this.to()));

  readonly triggerLabel = computed(() => {
    const f = this.from();
    const t = this.to();
    if (!f && !t) {
      return this.placeholder() || this.i18n.t('dateRange.placeholder');
    }
    if (f && t) {
      return f === t ? this.formatShort(f) : `${this.formatShort(f)} – ${this.formatShort(t)}`;
    }
    return f ? `${this.i18n.t('audit.filter.from')} ${this.formatShort(f)}` : `${this.i18n.t('audit.filter.to')} ${this.formatShort(t)}`;
  });

  readonly monthTitle = computed(() => {
    const d = new Date(this.viewYear(), this.viewMonth(), 1);
    const label = d.toLocaleDateString(this.i18n.locale(), { month: 'long', year: 'numeric' });
    return label.charAt(0).toUpperCase() + label.slice(1);
  });

  /** Mon..Sun weekday headers localized to EN / FR. */
  readonly weekdays = computed<string[]>(() => {
    const locale = this.i18n.locale();
    // 2024-01-01 was a Monday
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(2024, 0, 1 + i);
      return d.toLocaleDateString(locale, { weekday: 'short' }).replace(/\.$/, '').slice(0, 2);
    });
  });

  /** 42-day grid (6 weeks, Monday-first) for smooth, non-jumping month switching. */
  readonly days = computed<CalendarDay[]>(() => {
    const year = this.viewYear();
    const month = this.viewMonth();
    const firstOfMonth = new Date(year, month, 1);
    const mondayOffset = (firstOfMonth.getDay() + 6) % 7; // 0 = Mon .. 6 = Sun
    const start = new Date(year, month, 1 - mondayOffset);
    const cells: CalendarDay[] = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const iso = toIsoDate(d);
      cells.push({
        iso,
        day: d.getDate(),
        inMonth: d.getMonth() === month,
        isToday: iso === this.todayIso
      });
    }
    return cells;
  });

  private isInside(target: EventTarget | null): boolean {
    if (!(target instanceof Node)) {
      return false;
    }
    return this.host.nativeElement.contains(target) || (this.panelEl()?.nativeElement.contains(target) ?? false);
  }

  private readonly onDocMouseDown = (event: MouseEvent): void => {
    if (!this.isInside(event.target)) {
      this.close();
    }
  };

  private readonly onDocMouseUp = (): void => {
    if (!this.dragging()) {
      return;
    }
    this.dragging.set(false);
    const a = this.anchor();
    const h = this.hovered();
    // If user dragged across multiple days, commit immediately so the table updates right away!
    if (a && h && h !== a) {
      const [start, end] = a <= h ? [a, h] : [h, a];
      this.anchor.set(null);
      this.hovered.set(null);
      this.rangeChange.emit({ from: start, to: end });
    }
  };

  private readonly onDocKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && this.open()) {
      event.preventDefault();
      event.stopPropagation();
      this.close();
    }
  };

  private readonly onResize = (): void => {
    if (this.open()) {
      this.positionPanel();
    }
  };

  constructor() {
    inject(DestroyRef).onDestroy(() => this.unlisten());
  }

  toggle(): void {
    this.open() ? this.close() : this.openPanel();
  }

  openPanel(): void {
    if (this.open()) {
      return;
    }
    const seed = this.to() || this.from();
    if (seed) {
      const [y, m] = seed.split('-').map(Number);
      if (y && m) {
        this.viewYear.set(y);
        this.viewMonth.set(m - 1);
      }
    } else {
      const now = new Date();
      this.viewYear.set(now.getFullYear());
      this.viewMonth.set(now.getMonth());
    }
    this.anchor.set(null);
    this.hovered.set(null);
    this.dragging.set(false);
    this.positionPanel();
    this.open.set(true);
    this.doc.addEventListener('mousedown', this.onDocMouseDown, true);
    this.doc.addEventListener('mouseup', this.onDocMouseUp, true);
    this.doc.addEventListener('keydown', this.onDocKeyDown, true);
    window.addEventListener('resize', this.onResize);
  }

  close(): void {
    if (this.open()) {
      this.open.set(false);
      this.anchor.set(null);
      this.hovered.set(null);
      this.dragging.set(false);
      this.unlisten();
    }
  }

  prevMonth(): void {
    if (this.viewMonth() === 0) {
      this.viewYear.update((y) => y - 1);
      this.viewMonth.set(11);
    } else {
      this.viewMonth.update((m) => m - 1);
    }
  }

  nextMonth(): void {
    if (this.viewMonth() === 11) {
      this.viewYear.update((y) => y + 1);
      this.viewMonth.set(0);
    } else {
      this.viewMonth.update((m) => m + 1);
    }
  }

  /** Press on a day cell: starts a drag range OR finishes a 2-click range. */
  onDayMouseDown(day: CalendarDay, event: MouseEvent): void {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    const existingAnchor = this.anchor();
    if (existingAnchor && !this.dragging()) {
      // Completing a 2-click selection
      const [start, end] = existingAnchor <= day.iso ? [existingAnchor, day.iso] : [day.iso, existingAnchor];
      this.anchor.set(null);
      this.hovered.set(null);
      this.rangeChange.emit({ from: start, to: end });
      return;
    }
    // Start a fresh selection (can either drag to another day, or release & click a second day)
    this.anchor.set(day.iso);
    this.hovered.set(day.iso);
    this.dragging.set(true);
    // Live-update single-day anchor on the table right away when clicking
    this.rangeChange.emit({ from: day.iso, to: day.iso });
  }

  onDayEnter(day: CalendarDay): void {
    if (this.anchor()) {
      this.hovered.set(day.iso);
      if (this.dragging()) {
        const a = this.anchor()!;
        const [start, end] = a <= day.iso ? [a, day.iso] : [day.iso, a];
        this.rangeChange.emit({ from: start, to: end });
      }
    }
  }

  applyPreset(kind: 'today' | 'last7' | 'last30' | 'month'): void {
    const now = new Date();
    const end = toIsoDate(now);
    let start = end;
    if (kind === 'last7') {
      start = toIsoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6));
    } else if (kind === 'last30') {
      start = toIsoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29));
    } else if (kind === 'month') {
      start = toIsoDate(new Date(now.getFullYear(), now.getMonth(), 1));
    }
    this.viewYear.set(now.getFullYear());
    this.viewMonth.set(now.getMonth());
    this.anchor.set(null);
    this.hovered.set(null);
    this.dragging.set(false);
    this.rangeChange.emit({ from: start, to: end });
  }

  clear(event?: Event): void {
    event?.stopPropagation();
    this.anchor.set(null);
    this.hovered.set(null);
    this.dragging.set(false);
    this.rangeChange.emit({ from: '', to: '' });
  }

  isStart(iso: string): boolean {
    const r = this.previewRange();
    return !!r.start && iso === r.start;
  }

  isEnd(iso: string): boolean {
    const r = this.previewRange();
    return !!r.end && iso === r.end;
  }

  isInRange(iso: string): boolean {
    const r = this.previewRange();
    return !!r.start && !!r.end && iso > r.start && iso < r.end;
  }

  formatShort(iso: string): string {
    if (!iso) {
      return '';
    }
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    return dt.toLocaleDateString(this.i18n.locale(), { day: 'numeric', month: 'short', year: 'numeric' });
  }

  private positionPanel(): void {
    const rect = this.host.nativeElement.getBoundingClientRect();
    const width = 318;
    const estHeight = 380;
    const margin = 12;
    const below = window.innerHeight - rect.bottom - margin;
    const above = rect.top - margin;
    let top: number;
    if (below >= estHeight || below >= above) {
      top = Math.min(rect.bottom + 8, window.innerHeight - estHeight - margin);
    } else {
      top = rect.top - estHeight - 8;
    }
    top = Math.max(margin, top);
    const left = Math.max(margin, Math.min(rect.left, window.innerWidth - width - margin));
    this.panelStyle.set({
      left: `${left}px`,
      top: `${top}px`,
      width: `${width}px`,
      maxHeight: `${window.innerHeight - margin * 2}px`
    });
  }

  private unlisten(): void {
    this.doc.removeEventListener('mousedown', this.onDocMouseDown, true);
    this.doc.removeEventListener('mouseup', this.onDocMouseUp, true);
    this.doc.removeEventListener('keydown', this.onDocKeyDown, true);
    window.removeEventListener('resize', this.onResize);
  }
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
