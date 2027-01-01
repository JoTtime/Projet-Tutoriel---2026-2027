import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Subject, catchError, switchMap } from 'rxjs';

import { AuditApi } from '../../../core/api/audit.api';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { AuditLogEntry, AuditSummary } from '../../../core/models/audit.model';
import { SchoolContextService } from '../../../core/services/school-context.service';
import { DateRangeComponent, DateRangeValue } from '../../../shared/components/date-range/date-range.component';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { SelectComponent, SelectOption } from '../../../shared/components/select/select.component';
import { PortalDirective } from '../../../shared/directives/portal.directive';

/**
 * Immutable audit log (PB-06, F15): read-only, school-scoped journal of every tracked action and 403 refusal.
 * Supports full-text search, action/entity/school/sensitive filters, paging, field-level diff inspection and CSV export.
 */
@Component({
  selector: 'app-audit-home',
  imports: [FormsModule, RouterLink, DateRangeComponent, IconComponent, SelectComponent, TranslatePipe, PortalDirective],
  templateUrl: './audit-home.component.html',
  styleUrl: './audit-home.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'selected.set(null)' }
})
export class AuditHomeComponent {
  private readonly api = inject(AuditApi);
  private readonly schoolContext = inject(SchoolContextService);
  private readonly doc = inject(DOCUMENT);
  readonly i18n = inject(I18nService);

  // ---- data state
  readonly entries = signal<AuditLogEntry[]>([]);
  readonly summary = signal<AuditSummary | null>(null);
  readonly loading = signal(true);
  readonly loadFailed = signal(false);
  readonly exporting = signal(false);
  readonly total = signal(0);
  readonly pageIndex = signal(0);
  readonly totalPages = signal(1);
  readonly pageSize = signal(25);
  readonly pageSizeOptions: SelectOption[] = [
    { value: '10', label: '10' },
    { value: '25', label: '25' },
    { value: '50', label: '50' },
    { value: '100', label: '100' }
  ];

  // ---- filters
  readonly searchText = signal('');
  private readonly query = signal('');
  readonly actionFilter = signal('');
  readonly entityFilter = signal('');
  readonly schoolFilter = signal('');
  readonly fromDate = signal('');
  readonly toDate = signal('');
  readonly sensitiveOnly = signal(false);
  private searchTimer?: ReturnType<typeof setTimeout>;
  private readonly load$ = new Subject<void>();

  // ---- detail modal & toast
  readonly selected = signal<AuditLogEntry | null>(null);
  readonly toast = signal('');
  readonly toastError = signal(false);
  private toastTimer?: ReturnType<typeof setTimeout>;

  readonly hasMultipleSchools = computed(() => this.schoolContext.schools().length > 1);

  readonly actionOptions = computed<SelectOption[]>(() => [
    { value: '', label: this.i18n.t('audit.filter.allActions') },
    ...(this.summary()?.actions ?? []).map((code) => ({
      value: code,
      label: this.actionLabel(code),
      badge: code
    }))
  ]);

  readonly entityOptions = computed<SelectOption[]>(() => [
    { value: '', label: this.i18n.t('audit.filter.allEntities') },
    ...(this.summary()?.entities ?? []).map((code) => ({
      value: code,
      label: this.entityLabel(code),
      badge: code
    }))
  ]);

  readonly schoolOptions = computed<SelectOption[]>(() => [
    { value: '', label: this.i18n.t('audit.filter.allSchools') },
    ...this.schoolContext.schools().map((s) => ({
      value: s.code,
      label: s.label,
      badge: s.code
    }))
  ]);

  readonly rangeFrom = computed(() => (this.total() === 0 ? 0 : this.pageIndex() * this.pageSize() + 1));
  readonly rangeTo = computed(() => Math.min(this.total(), this.pageIndex() * this.pageSize() + this.entries().length));

  constructor() {
    effect(() => {
      const open = this.selected() !== null;
      this.doc.documentElement.classList.toggle('modal-open', open);
      this.doc.querySelector('app-root')?.toggleAttribute('inert', open);
    });
    inject(DestroyRef).onDestroy(() => {
      this.doc.documentElement.classList.remove('modal-open');
      this.doc.querySelector('app-root')?.removeAttribute('inert');
      clearTimeout(this.searchTimer);
      clearTimeout(this.toastTimer);
    });

    this.load$
      .pipe(
        switchMap(() => {
          this.loading.set(true);
          this.loadFailed.set(false);
          return this.api
            .search({
              q: this.query() || undefined,
              action: this.actionFilter() || undefined,
              entity: this.entityFilter() || undefined,
              school: this.schoolFilter() || undefined,
              from: this.fromIso(),
              to: this.toIso(),
              sensitive: this.sensitiveOnly() || undefined,
              page: this.pageIndex(),
              size: this.pageSize()
            })
            .pipe(
              catchError(() => {
                this.loading.set(false);
                this.loadFailed.set(true);
                return EMPTY;
              })
            );
        }),
        takeUntilDestroyed()
      )
      .subscribe((page) => {
        this.loading.set(false);
        this.entries.set(page.entries);
        this.total.set(page.totalElements);
        this.totalPages.set(Math.max(1, page.totalPages));
        this.pageIndex.set(page.page);
      });

    this.reload();
  }

  reload(): void {
    this.load$.next();
    this.loadSummary();
  }

  private loadSummary(): void {
    this.api.summary(this.schoolFilter() || undefined).subscribe({
      next: (s) => this.summary.set(s),
      error: () => undefined
    });
  }

  // ------------------------------------------------------------------ filters & paging

  onSearch(value: string): void {
    this.searchText.set(value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.query.set(value);
      this.pageIndex.set(0);
      this.load$.next();
    }, 280);
  }

  setAction(value: string): void {
    this.actionFilter.set(value);
    this.pageIndex.set(0);
    this.load$.next();
  }

  setEntity(value: string): void {
    this.entityFilter.set(value);
    this.pageIndex.set(0);
    this.load$.next();
  }

  setSchool(value: string): void {
    this.schoolFilter.set(value);
    this.pageIndex.set(0);
    this.reload();
  }

  setDateRange(range: DateRangeValue): void {
    this.fromDate.set(range.from);
    this.toDate.set(range.to);
    this.pageIndex.set(0);
    this.load$.next();
  }

  clearDates(): void {
    this.setDateRange({ from: '', to: '' });
  }

  private fromIso(): string | undefined {
    const raw = this.fromDate().trim();
    if (!raw) {
      return undefined;
    }
    const d = new Date(`${raw}T00:00:00`);
    return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
  }

  private toIso(): string | undefined {
    const raw = this.toDate().trim();
    if (!raw) {
      return undefined;
    }
    const d = new Date(`${raw}T23:59:59.999`);
    return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
  }

  toggleSensitive(): void {
    this.sensitiveOnly.update((v) => !v);
    this.pageIndex.set(0);
    this.load$.next();
  }

  setPageSize(value: string): void {
    const n = Number(value);
    if (Number.isInteger(n) && n > 0) {
      this.pageSize.set(n);
      this.pageIndex.set(0);
      this.load$.next();
    }
  }

  goTo(page: number): void {
    if (page < 0 || page >= this.totalPages()) {
      return;
    }
    this.pageIndex.set(page);
    this.load$.next();
  }

  // ------------------------------------------------------------------ inspection & export

  inspect(entry: AuditLogEntry): void {
    this.selected.set(entry);
  }

  exportLog(): void {
    if (this.exporting()) {
      return;
    }
    this.exporting.set(true);
    this.api
      .exportCsv({
        q: this.query() || undefined,
        action: this.actionFilter() || undefined,
        entity: this.entityFilter() || undefined,
        school: this.schoolFilter() || undefined,
        from: this.fromIso(),
        to: this.toIso(),
        sensitive: this.sensitiveOnly() || undefined
      })
      .subscribe({
        next: (blob) => {
          this.exporting.set(false);
          const url = URL.createObjectURL(blob);
          const link = this.doc.createElement('a');
          link.href = url;
          link.download = 'audit-log.csv';
          link.click();
          URL.revokeObjectURL(url);
          this.showToast(this.i18n.t('audit.exported'), false);
        },
        error: () => {
          this.exporting.set(false);
          this.showToast(this.i18n.t('audit.exportFailed'), true);
        }
      });
  }

  // ------------------------------------------------------------------ formatting helpers

  actionLabel(action: string): string {
    const key = `audit.act.${action}`;
    const label = this.i18n.t(key);
    return label === key ? action : label;
  }

  entityLabel(entity: string): string {
    const key = `audit.ent.${entity}`;
    const label = this.i18n.t(key);
    return label === key ? entity : label;
  }

  /** Chip tone: amber for sensitive/security alerts, blue for data mutations, neutral slate for routine/auth events. */
  actionTone(entry: AuditLogEntry): 'amber' | 'blue' | '' {
    if (entry.sensitive) {
      return 'amber';
    }
    if (['CREATE', 'UPDATE', 'IMPORT', 'OPEN', 'CLOSE', 'ARCHIVE', 'ACTIVATE', 'UPDATE_LOGO'].includes(entry.action)) {
      return 'blue';
    }
    return '';
  }

  targetTitle(entry: AuditLogEntry): string {
    const base = this.entityLabel(entry.entity);
    const snap = entry.after ?? entry.before;
    const hint =
      (typeof snap?.['operation'] === 'string' && snap['operation']) ||
      (typeof snap?.['libelle'] === 'string' && snap['libelle']) ||
      (typeof snap?.['code'] === 'string' && snap['code']) ||
      (typeof snap?.['email'] === 'string' && snap['email']) ||
      (typeof snap?.['login'] === 'string' && snap['login']) ||
      '';
    if (hint) {
      return `${base} · ${hint}`;
    }
    if (entry.entity === 'Utilisateur' && entry.actor) {
      const client = typeof snap?.['client'] === 'string' ? ` (${snap['client']})` : '';
      return `${entry.actor}${client}`;
    }
    return entry.entityId != null ? `${base} #${entry.entityId}` : base;
  }

  formatDateTime(iso: string): string {
    if (!iso) {
      return '—';
    }
    return new Date(iso).toLocaleString(this.i18n.locale(), {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  }

  snapshotEntries(map: Record<string, unknown> | null): { key: string; value: string }[] {
    if (!map) {
      return [];
    }
    return Object.entries(map).map(([key, val]) => ({
      key,
      value: this.formatValue(val)
    }));
  }

  private formatValue(val: unknown): string {
    if (val === null || val === undefined) {
      return '—';
    }
    if (Array.isArray(val)) {
      return val.map((item) => (typeof item === 'object' ? JSON.stringify(item) : String(item))).join(', ');
    }
    if (typeof val === 'object') {
      return JSON.stringify(val);
    }
    return String(val);
  }

  private showToast(message: string, isError: boolean): void {
    this.toast.set(message);
    this.toastError.set(isError);
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(''), isError ? 6000 : 3500);
  }
}
