import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';

import { AcademicYearApi } from '../../../core/api/academic-year.api';
import { SelectedYearService } from '../../../core/services/selected-year.service';
import { I18nService, TranslateParams } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import {
  AcademicYear,
  AcademicYearDraft,
  SemesterDraft,
  YEAR_STATUSES,
  YearContent,
  YearHistoryEntry,
  YearStatus,
  YearTransition
} from '../../../core/models/academic-year.model';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { PortalDirective } from '../../../shared/directives/portal.directive';

/** A status change waiting for the Administrator's confirmation. */
interface PendingChange {
  year: AcademicYear;
  /** Open, close, archive, or delete a planned year created by mistake. */
  target: YearTransition | 'SUPPRIMER';
}

/** A refusal of the server: its sentence and, for a blocked closing, the deliberations still open. */
interface Refusal {
  text: string;
  items: string[];
}

type Problem = { key: string; params?: TranslateParams } | null;

const LABEL = /^(\d{4})-(\d{4})$/;
const DAY = 86_400_000;

// Same limits as the server (AcademicYearService).
const FIRST_YEAR_ALLOWED = 2000;
const YEARS_AHEAD = 1;
const MIN_DAYS = 150;
const MAX_DAYS = 430;
const OPEN_LEAD_DAYS = 30;

/**
 * Academic years (PB-10, F01, UC-04). Years are shared by SJI and SJM; each has two semesters.
 * A year only moves forward: planned, open, closed, archived. One year is open at a time; a year that is over
 * can be closed straight from planned (to load the results of earlier years). A planned or open year can be
 * edited, an open one only with a reason. Closing and archiving ask for a reason. Every change goes to the audit log.
 * The server checks every rule again; its refusals are shown in the dialog that asked for the change.
 * The Administration area is reserved to the Administrator (route guard), and the server refuses anyone else.
 */
@Component({
  selector: 'app-academic-years',
  imports: [ReactiveFormsModule, PageHeaderComponent, IconComponent, TranslatePipe, PortalDirective],
  templateUrl: './academic-years.component.html',
  styleUrl: './academic-years.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'onEscape()' }
})
export class AcademicYearsComponent {
  private readonly api = inject(AcademicYearApi);
  private readonly yearContext = inject(SelectedYearService);
  private readonly fb = inject(FormBuilder);
  private readonly document = inject(DOCUMENT);
  readonly i18n = inject(I18nService);
  private readonly firstField = viewChild<ElementRef<HTMLInputElement>>('firstField');

  readonly statuses = YEAR_STATUSES;
  readonly today = isoDay(new Date());

  // ---- list
  readonly years = signal<AcademicYear[]>([]);
  readonly loading = signal(true);
  readonly loadFailed = signal(false);
  readonly filter = signal<YearStatus | ''>('');
  readonly shown = computed(() => {
    const f = this.filter();
    return f ? this.years().filter((y) => y.status === f) : this.years();
  });
  /** The open year (one at most). */
  readonly openYear = computed(() => this.years().find((y) => y.status === 'OUVERTE') ?? null);
  /** The year chosen in the header, the main element of the page; the open year until the header has read the years. */
  readonly current = computed(() => {
    const chosen = this.yearContext.selected();
    return (chosen && this.years().find((y) => y.id === chosen.id)) ?? this.openYear();
  });
  /** Where the semesters and today fall on the bar of the open year (percent of the year). */
  readonly timeline = computed(() => {
    const y = this.current();
    if (!y) {
      return null;
    }
    const start = time(y.start);
    const length = Math.max(DAY, time(y.end) - start);
    const pos = (iso: string) => Math.min(100, Math.max(0, ((time(iso) - start) / length) * 100));
    const parts = y.semesters
      .filter((s) => s.start && s.end)
      .map((s) => ({ rank: s.rank, label: s.label, left: pos(s.start!), width: Math.max(1, pos(s.end!) - pos(s.start!)) }));
    const now = time(this.today);
    const inside = now >= start && now <= time(y.end);
    const active = y.semesters.find((s) => s.start && s.end && this.today >= s.start && this.today <= s.end) ?? null;
    return { parts, today: inside ? pos(this.today) : null, active, daysLeft: Math.ceil((time(y.end) - now) / DAY) };
  });

  // ---- detail panel of one year
  readonly detail = signal<AcademicYear | null>(null);
  readonly content = signal<YearContent | null>(null);
  readonly contentFailed = signal(false);
  readonly history = signal<YearHistoryEntry[] | null>(null);
  readonly historyFailed = signal(false);
  /** Deliberations of the shown year, status by status, and their total. */
  readonly deliberations = computed(() => {
    const c = this.content();
    const rows = Object.entries(c?.deliberations ?? {}).map(([status, count]) => ({ status, count }));
    return { rows, total: rows.reduce((sum, r) => sum + r.count, 0) };
  });

  // ---- create / edit
  readonly formOpen = signal(false);
  readonly editing = signal<AcademicYear | null>(null);
  readonly formError = signal('');
  readonly saving = signal(false);
  readonly form = this.fb.nonNullable.group({
    label: [''],
    start: [''],
    end: [''],
    s1Label: [''],
    s1Start: [''],
    s1End: [''],
    s2Label: [''],
    s2Start: [''],
    s2End: [''],
    reason: ['']
  });

  // ---- open / close / archive
  readonly pending = signal<PendingChange | null>(null);
  readonly statusReason = signal('');
  readonly statusError = signal<Refusal | null>(null);
  readonly changing = signal(false);

  readonly toast = signal('');
  private toastTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    // While a dialog is open, the page transition must not trap the fixed overlay (see styles.scss).
    effect(() => {
      const open = this.formOpen() || this.pending() !== null || this.detail() !== null;
      this.document.documentElement.classList.toggle('modal-open', open);
    });
    inject(DestroyRef).onDestroy(() => {
      this.document.documentElement.classList.remove('modal-open');
      clearTimeout(this.toastTimer);
    });
    this.load();
  }

  // ------------------------------------------------------------------ list

  /** The loading state shows only on the first load: after a change, the page stays in place while it refreshes. */
  load(): void {
    this.loading.set(this.years().length === 0);
    this.api.list().subscribe({
      next: (years) => {
        this.years.set(years);
        // The header list and the dashboards follow (new year, new status).
        this.yearContext.setYears(years);
        // The panel follows the change made from it (new status, new dates).
        const shown = this.detail();
        if (shown) {
          this.detail.set(years.find((y) => y.id === shown.id) ?? null);
        }
        this.loading.set(false);
        this.loadFailed.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.loadFailed.set(true);
      }
    });
  }

  count(status: YearStatus | ''): number {
    return status ? this.years().filter((y) => y.status === status).length : this.years().length;
  }

  /** "1 Oct 2026" in the language of the interface. */
  day(iso: string | null): string {
    return iso
      ? new Date(`${iso}T00:00:00`).toLocaleDateString(this.i18n.locale(), { day: 'numeric', month: 'short', year: 'numeric' })
      : '';
  }

  period(start: string | null, end: string | null): string {
    return start && end ? this.i18n.t('years.period', { start: this.day(start), end: this.day(end) }) : this.i18n.t('years.noDates');
  }

  /** A planned year already over can be closed directly (to load the results of a past year). */
  isOver(y: AcademicYear): boolean {
    return y.end < this.today;
  }

  canEdit(y: AcademicYear): boolean {
    return y.status === 'PLANIFIEE' || y.status === 'OUVERTE';
  }

  // ------------------------------------------------------------------ detail panel

  /** A click on a year in the list: it becomes the year shown everywhere, and its panel opens. */
  chooseAndOpen(y: AcademicYear): void {
    this.yearContext.select(y.id);
    this.openDetail(y);
  }

  /** Back to the open year in the header and on this page. */
  showOpenYear(): void {
    const open = this.openYear();
    if (open) {
      this.yearContext.select(open.id);
    }
  }

  openDetail(y: AcademicYear): void {
    this.detail.set(y);
    this.content.set(null);
    this.contentFailed.set(false);
    this.api.content(y.id).subscribe({
      next: (c) => this.content.set(c),
      error: () => this.contentFailed.set(true)
    });
    this.loadHistory(y.id);
  }

  closeDetail(): void {
    this.detail.set(null);
  }

  private loadHistory(id: number): void {
    this.history.set(null);
    this.historyFailed.set(false);
    this.api.history(id).subscribe({
      next: (lines) => this.history.set(lines),
      error: () => this.historyFailed.set(true)
    });
  }

  /** Escape closes the dialog on top first, then the panel. */
  onEscape(): void {
    if (this.pending()) {
      this.closeStatus();
    } else if (this.formOpen()) {
      this.closeForm();
    } else {
      this.closeDetail();
    }
  }

  /** "Year" or the name of the semester a history line is about. */
  historyObject(line: YearHistoryEntry): string {
    if (line.object === 'Semestre') {
      const s = this.detail()?.semesters.find((x) => x.id === line.objectId);
      return s?.label ?? this.i18n.t('years.hist.semester');
    }
    return this.i18n.t('years.hist.year');
  }

  /** A changed value, readable: a status in words, a date in the interface language. */
  historyValue(field: string, value: string | null): string {
    if (value === null || value === '') {
      return this.i18n.t('years.hist.empty');
    }
    if (field === 'statut') {
      return this.i18n.t('years.status.' + value);
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return this.day(value);
    }
    return value;
  }

  /** Label of a key known to the dictionary, or the code itself (a deliberation status not translated yet). */
  label(key: string, code: string): string {
    const text = this.i18n.t(key);
    return text === key ? code : text;
  }

  when(iso: string): string {
    return new Date(iso).toLocaleString(this.i18n.locale(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  // ------------------------------------------------------------------ create / edit

  openCreate(): void {
    this.editing.set(null);
    this.form.reset();
    this.formError.set('');
    this.formOpen.set(true);
    setTimeout(() => this.firstField()?.nativeElement.focus());
  }

  openEdit(y: AcademicYear): void {
    const s1 = y.semesters.find((s) => s.rank === 1);
    const s2 = y.semesters.find((s) => s.rank === 2);
    this.editing.set(y);
    this.form.reset({
      label: y.label,
      start: y.start,
      end: y.end,
      s1Label: s1?.label ?? 'Semestre 1',
      s1Start: s1?.start ?? '',
      s1End: s1?.end ?? '',
      s2Label: s2?.label ?? 'Semestre 2',
      s2Start: s2?.start ?? '',
      s2End: s2?.end ?? '',
      reason: ''
    });
    this.formError.set('');
    this.formOpen.set(true);
    setTimeout(() => this.firstField()?.nativeElement.focus());
  }

  closeForm(): void {
    this.formOpen.set(false);
  }

  /** On a new year, a complete label proposes the usual dates (1 October to 31 July) while they are empty. */
  onLabel(): void {
    if (this.editing()) {
      return;
    }
    const m = LABEL.exec(this.form.controls.label.value.trim());
    if (!m || Number(m[2]) !== Number(m[1]) + 1) {
      return;
    }
    if (!this.form.controls.start.value) {
      this.form.controls.start.setValue(`${m[1]}-10-01`);
    }
    if (!this.form.controls.end.value) {
      this.form.controls.end.setValue(`${m[2]}-07-31`);
    }
  }

  save(): void {
    const v = this.form.getRawValue();
    const year = this.editing();
    const draft: AcademicYearDraft = { label: v.label.trim(), start: v.start, end: v.end, reason: v.reason.trim() };
    if (year) {
      draft.semesters = [
        { rank: 1, label: v.s1Label.trim(), start: v.s1Start || null, end: v.s1End || null },
        { rank: 2, label: v.s2Label.trim(), start: v.s2Start || null, end: v.s2End || null }
      ];
    }
    const problem = this.check(draft, year);
    if (problem) {
      this.formError.set(this.i18n.t(problem.key, problem.params));
      return;
    }
    this.saving.set(true);
    const call = year ? this.api.update(year.id, draft) : this.api.create(draft);
    call.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.closeForm();
        this.load();
        this.showToast(year ? 'years.toast.saved' : 'years.toast.created', { label: saved.label });
        this.refreshHistory(saved.id);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        if (err instanceof HttpErrorResponse && err.status === 409) {
          this.formError.set(this.i18n.t('years.err.exists', { label: draft.label }));
          return;
        }
        this.formError.set(serverMessage(err) || this.i18n.t('years.err.save'));
      }
    });
  }

  /** Same rules as the server, checked first to answer at once. Returns the first problem found. */
  private check(d: AcademicYearDraft, year: AcademicYear | null): Problem {
    const m = LABEL.exec(d.label);
    if (!m) {
      return { key: 'years.err.label' };
    }
    const first = Number(m[1]);
    if (Number(m[2]) !== first + 1) {
      return { key: 'years.err.labelYears', params: { suggestion: `${first}-${first + 1}` } };
    }
    if (!d.start || !d.end) {
      return { key: 'years.err.dates' };
    }
    if (Number(d.start.slice(0, 4)) !== first) {
      return { key: 'years.err.startYear', params: { year: first } };
    }
    if (Number(d.end.slice(0, 4)) !== first + 1) {
      return { key: 'years.err.endYear', params: { year: first + 1 } };
    }
    if (d.end <= d.start) {
      return { key: 'years.err.order' };
    }
    if (first < FIRST_YEAR_ALLOWED) {
      return { key: 'years.err.tooOld', params: { year: FIRST_YEAR_ALLOWED } };
    }
    const latest = Number(this.today.slice(0, 4)) + YEARS_AHEAD;
    if (first > latest) {
      return { key: 'years.err.tooFar', params: { latest: `${latest}-${latest + 1}` } };
    }
    const days = Math.round((time(d.end) - time(d.start)) / DAY);
    if (days < MIN_DAYS || days > MAX_DAYS) {
      return { key: 'years.err.duration', params: { days } };
    }
    const overlapped = this.years().find((o) => o.id !== year?.id && o.start <= d.end && o.end >= d.start);
    if (overlapped) {
      return { key: 'years.err.overlap', params: { label: overlapped.label } };
    }
    if (year && year.status !== 'PLANIFIEE' && d.label !== year.label) {
      return { key: 'years.err.labelLocked' };
    }
    for (const s of d.semesters ?? []) {
      const problem = checkSemester(s, d);
      if (problem) {
        return problem;
      }
    }
    const [s1, s2] = d.semesters ?? [];
    if (s1 && s2) {
      if (s1.end && s2.start && s2.start <= s1.end) {
        return { key: 'years.err.semesterOrder', params: { date: this.day(s1.end) } };
      }
      if (s1.label.toLowerCase() === s2.label.toLowerCase()) {
        return { key: 'years.err.semesterLabels' };
      }
    }
    if (year?.status === 'OUVERTE' && !d.reason) {
      return { key: 'years.err.reasonOpen' };
    }
    return null;
  }

  // ------------------------------------------------------------------ open / close / archive

  askStatus(year: AcademicYear, target: YearTransition | 'SUPPRIMER'): void {
    this.statusReason.set('');
    this.statusError.set(null);
    this.pending.set({ year, target });
  }

  closeStatus(): void {
    this.pending.set(null);
  }

  /** Closing and archiving need a reason; opening does not. */
  needsReason(target: YearTransition | 'SUPPRIMER'): boolean {
    return target === 'CLOTUREE' || target === 'ARCHIVEE';
  }

  /** Why an action is not possible yet (in the interface language), or '' when it is. The server checks again. */
  blocked(y: AcademicYear, target: 'OUVERTE' | 'CLOTUREE'): string {
    if (target === 'CLOTUREE') {
      return y.status === 'OUVERTE' && this.today < y.end
        ? this.i18n.t('years.block.notOver', { date: this.day(y.end) })
        : '';
    }
    if (y.status !== 'PLANIFIEE') {
      return '';
    }
    const open = this.openYear();
    if (open && open.id !== y.id) {
      return this.i18n.t('years.block.oneOpen', { label: open.label });
    }
    const from = isoDay(new Date(time(y.start) - OPEN_LEAD_DAYS * DAY));
    if (this.today < from) {
      return this.i18n.t('years.block.tooEarly', { label: y.label, date: this.day(y.start), from: this.day(from) });
    }
    if (y.semesters.some((s) => !s.start || !s.end)) {
      return this.i18n.t('years.block.semesters');
    }
    const later = this.years().find((o) => o.id !== y.id && o.start > y.start && o.status !== 'PLANIFIEE');
    return later ? this.i18n.t('years.block.order', { label: later.label }) : '';
  }

  /** The reason the main action of a year is not possible yet, shown under its buttons. */
  mainBlock(y: AcademicYear): string {
    if (y.status === 'OUVERTE') {
      return this.blocked(y, 'CLOTUREE');
    }
    return y.status === 'PLANIFIEE' && !this.isOver(y) ? this.blocked(y, 'OUVERTE') : '';
  }

  confirmStatus(): void {
    const p = this.pending();
    if (!p) {
      return;
    }
    const reason = this.statusReason().trim();
    if (this.needsReason(p.target) && !reason) {
      this.statusError.set({ text: this.i18n.t('years.err.reason'), items: [] });
      return;
    }
    this.changing.set(true);
    if (p.target === 'SUPPRIMER') {
      this.api.remove(p.year.id).subscribe({
        next: () => {
          this.changing.set(false);
          this.pending.set(null);
          if (this.detail()?.id === p.year.id) {
            this.closeDetail();
          }
          this.load();
          this.showToast('years.toast.SUPPRIMER', { label: p.year.label });
        },
        error: (err: unknown) => {
          this.changing.set(false);
          this.statusError.set(this.refusal(err, p));
        }
      });
      return;
    }
    this.api.changeStatus(p.year.id, p.target, reason).subscribe({
      next: (y) => {
        this.changing.set(false);
        this.pending.set(null);
        this.load();
        this.showToast(`years.toast.${p.target}`, { label: y.label });
        this.refreshHistory(y.id);
      },
      error: (err: unknown) => {
        this.changing.set(false);
        this.statusError.set(this.refusal(err, p));
      }
    });
  }

  /** "X is already open" (409) and "N deliberation(s) ... are not closed yet: a; b" (422), in the interface language. */
  private refusal(err: unknown, p: PendingChange): Refusal {
    const message = serverMessage(err);
    const status = err instanceof HttpErrorResponse ? err.status : 0;
    if (status === 409 && p.target === 'SUPPRIMER') {
      return { text: this.i18n.t('years.err.deleteHeld'), items: [] };
    }
    if (status === 409 && p.target === 'OUVERTE') {
      const open = this.openYear()?.label ?? message.split(' ')[0];
      return { text: this.i18n.t('years.err.oneOpen', { label: open }), items: [] };
    }
    const blocked = /^(\d+) deliberation\(s\) of .+? are not closed yet: (.+)$/s.exec(message);
    if (blocked) {
      return {
        text: this.i18n.plural('years.err.deliberations', Number(blocked[1]), { label: p.year.label }),
        items: blocked[2].split(/;\s*/).filter((s) => s.trim())
      };
    }
    const missing = /^The year .+? cannot be closed: (\d+) class\(es\) have no closed deliberation yet: (.+)$/s.exec(message);
    if (missing) {
      return {
        text: this.i18n.plural('years.err.classesMissing', Number(missing[1]), { label: p.year.label }),
        items: missing[2].split(/;\s*/).filter((s) => s.trim())
      };
    }
    return { text: message || this.i18n.t('years.err.save'), items: [] };
  }

  // ------------------------------------------------------------------ helpers

  private refreshHistory(id: number): void {
    if (this.detail()?.id === id) {
      this.loadHistory(id);
    }
  }

  private showToast(key: string, params?: TranslateParams): void {
    this.toast.set(this.i18n.t(key, params));
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(''), 4200);
  }
}

function checkSemester(s: SemesterDraft, d: AcademicYearDraft): Problem {
  if (!s.label) {
    return { key: 'years.err.semesterLabel', params: { rank: s.rank } };
  }
  if (!s.start !== !s.end) {
    return { key: 'years.err.semesterBoth', params: { rank: s.rank } };
  }
  if (s.start && s.end) {
    if (s.end <= s.start) {
      return { key: 'years.err.semesterDates', params: { rank: s.rank } };
    }
    if (s.start < d.start || s.end > d.end) {
      return { key: 'years.err.semesterInside', params: { rank: s.rank } };
    }
  }
  return null;
}

function time(iso: string): number {
  return new Date(`${iso}T00:00:00`).getTime();
}

function isoDay(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The `message` of the backend error body ({ status, error, message, details }). */
function serverMessage(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    const body = err.error as { message?: unknown } | null;
    if (body && typeof body.message === 'string') {
      return body.message;
    }
  }
  return '';
}
