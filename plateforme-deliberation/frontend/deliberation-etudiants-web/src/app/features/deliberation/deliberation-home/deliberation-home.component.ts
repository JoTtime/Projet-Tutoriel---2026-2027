import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';

import { ACCESS } from '../../../core/config/access.config';
import { DeliberationApi } from '../../../core/api/deliberation.api';
import { fold } from '../../../core/i18n/fold';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import {
  CohortOption,
  DeliberationHistoryEntry,
  DeliberationSession,
  DeliberationStatus,
  EligibleJuryUser
} from '../../../core/models/deliberation.model';
import { AuthService } from '../../../core/services/auth.service';
import { SelectedYearService } from '../../../core/services/selected-year.service';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';
import { SelectComponent, SelectOption } from '../../../shared/components/select/select.component';
import { PortalDirective } from '../../../shared/directives/portal.directive';

/**
 * Deliberation sessions of the selected academic year (PB-28, UC-13):
 * one session per cohort, created in status OUVERTE with its active rule version and appointed jury.
 */
@Component({
  selector: 'app-deliberation-home',
  imports: [FormsModule, PageHeaderComponent, IconComponent, SelectComponent, TranslatePipe, PortalDirective],
  templateUrl: './deliberation-home.component.html',
  styleUrl: './deliberation-home.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'onEscape()' }
})
export class DeliberationHomeComponent {
  private readonly api = inject(DeliberationApi);
  private readonly auth = inject(AuthService);
  private readonly yearContext = inject(SelectedYearService);
  readonly i18n = inject(I18nService);

  /** Only users holding OPEN_DELIBERATION can open sessions or update juries. */
  readonly readOnly = signal(!this.auth.can(ACCESS.openDeliberation));

  readonly selectedYear = this.yearContext.selected;
  readonly canOpenForSelectedYear = computed(
    () => !this.readOnly() && this.selectedYear()?.status === 'OUVERTE'
  );

  // ---- list state
  readonly sessions = signal<DeliberationSession[]>([]);
  readonly loading = signal(false);
  readonly loadFailed = signal(false);

  // ---- search, filter & pagination
  readonly searchQuery = signal('');
  readonly statusFilter = signal<DeliberationStatus | ''>('');
  readonly pageIndex = signal(0);
  readonly pageSize = signal(10);
  readonly pageSizeOptions: SelectOption[] = [
    { value: '10', label: '10' },
    { value: '25', label: '25' },
    { value: '50', label: '50' },
    { value: '100', label: '100' }
  ];
  readonly statusFilterOptions = computed<SelectOption[]>(() => [
    { value: '', label: this.i18n.t('delib.filter.allStatuses') },
    ...(['OUVERTE', 'PRE_DELIBEREE', 'EN_RATTRAPAGE', 'CLOTUREE', 'ROUVERTE', 'ARCHIVEE'] as DeliberationStatus[]).map(
      (st) => ({ value: st, label: this.i18n.t(`delib.status.${st}`) })
    )
  ]);

  readonly filteredSessions = computed(() => {
    const q = fold(this.searchQuery());
    const st = this.statusFilter();
    return this.sessions().filter((s) => {
      if (st && s.status !== st) {
        return false;
      }
      if (!q) {
        return true;
      }
      const chair = s.chair ? `${s.chair.firstName} ${s.chair.lastName}` : '';
      const members = s.members.map((m) => `${m.firstName} ${m.lastName}`).join(' ');
      const haystack = fold(
        `${s.classLabel ?? ''} ${s.programmeLabel} ${s.specialisationLabel ?? ''} ${s.cycleLabel} ${s.rule?.code ?? ''} ${chair} ${members} level ${s.level} niveau ${s.level}`
      );
      return haystack.includes(q);
    });
  });

  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.filteredSessions().length / this.pageSize())));
  readonly safePage = computed(() => Math.min(this.pageIndex(), this.totalPages() - 1));
  readonly pagedSessions = computed(() => {
    const start = this.safePage() * this.pageSize();
    return this.filteredSessions().slice(start, start + this.pageSize());
  });
  readonly rangeFrom = computed(() => (this.filteredSessions().length === 0 ? 0 : this.safePage() * this.pageSize() + 1));
  readonly rangeTo = computed(() => Math.min(this.filteredSessions().length, (this.safePage() + 1) * this.pageSize()));

  // ---- reference options for open/edit dialogs
  readonly cohorts = signal<CohortOption[]>([]);
  readonly eligibleUsers = signal<EligibleJuryUser[]>([]);
  readonly chairCandidates = computed(() => this.eligibleUsers().filter((u) => u.canChair));
  readonly cohortSelectOptions = computed<SelectOption[]>(() =>
    this.cohorts().map((c) => {
      const level = this.i18n.t('delib.level', { n: c.level });
      const statusHint =
        c.sessionId !== null
          ? this.i18n.t('delib.form.cohortOpened')
          : c.activeRule === null
            ? this.i18n.t('delib.form.cohortNoRule')
            : `${c.programmeLabel ?? ''} · ${c.cycleLabel}`;
      return {
        value: String(c.classId),
        label: `${c.classLabel} (${level})`,
        hint: statusHint,
        badge: c.cycleCode,
        disabled: c.sessionId !== null || c.activeRule === null
      };
    })
  );
  readonly chairSelectOptions = computed<SelectOption[]>(() =>
    this.chairCandidates().map((u) => ({
      value: String(u.id),
      label: `${u.firstName} ${u.lastName}`,
      hint: u.email ?? undefined
    }))
  );

  // ---- open session dialog
  readonly openDialog = signal(false);
  readonly chosenClassId = signal<number | null>(null);
  readonly selectedCohort = computed<CohortOption | null>(() => {
    const id = this.chosenClassId();
    return id == null ? null : (this.cohorts().find((c) => c.classId === id) ?? null);
  });
  readonly chairId = signal<number | null>(null);
  readonly memberIds = signal<number[]>([]);
  readonly reason = signal('');
  readonly formError = signal<string | null>(null);
  readonly saving = signal(false);

  readonly memberDropdownOpen = signal(false);
  readonly memberSearch = signal('');
  readonly memberCandidates = computed(() => {
    const chair = this.chairId();
    return this.eligibleUsers().filter((u) => u.id !== chair);
  });
  readonly filteredMemberCandidates = computed(() => {
    const q = this.memberSearch().trim().toLowerCase();
    const list = this.memberCandidates();
    if (!q) {
      return list;
    }
    return list.filter((u) =>
      `${u.firstName} ${u.lastName} ${u.email ?? ''}`.toLowerCase().includes(q)
    );
  });
  readonly selectedMembers = computed(() => {
    const ids = this.memberIds();
    return this.memberCandidates().filter((u) => ids.includes(u.id));
  });

  // ---- detail side pane & edit jury dialog
  readonly detail = signal<DeliberationSession | null>(null);
  readonly history = signal<DeliberationHistoryEntry[] | null>(null);
  readonly historyFailed = signal(false);
  readonly editingJury = signal<DeliberationSession | null>(null);

  // ---- toast
  readonly toast = signal<string | null>(null);
  private toastTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    if (this.yearContext.years() === null) {
      this.yearContext.load();
    }
    effect(() => {
      const year = this.selectedYear();
      if (year) {
        this.loadSessions(year.id);
      } else {
        this.sessions.set([]);
      }
    });
  }

  loadSessions(yearId?: number): void {
    const id = yearId ?? this.selectedYear()?.id;
    if (!id) {
      return;
    }
    this.loading.set(true);
    this.loadFailed.set(false);
    this.api.list(id).subscribe({
      next: (rows) => {
        this.sessions.set(rows);
        this.loading.set(false);
        const currentDetail = this.detail();
        if (currentDetail) {
          const refreshed = rows.find((r) => r.id === currentDetail.id);
          this.detail.set(refreshed ?? null);
        }
      },
      error: () => {
        this.loading.set(false);
        this.loadFailed.set(true);
      }
    });
  }

  onSearchChange(value: string): void {
    this.searchQuery.set(value);
    this.pageIndex.set(0);
  }

  onStatusFilterChange(value: string): void {
    this.statusFilter.set(value as DeliberationStatus | '');
    this.pageIndex.set(0);
  }

  setPageSize(value: string): void {
    const n = Number(value);
    if (Number.isInteger(n) && n > 0) {
      this.pageSize.set(n);
      this.pageIndex.set(0);
    }
  }

  goToPage(page: number): void {
    if (page >= 0 && page < this.totalPages()) {
      this.pageIndex.set(page);
    }
  }

  // ---- open session dialog actions

  openCreateDialog(): void {
    const year = this.selectedYear();
    if (!year || year.status !== 'OUVERTE') {
      return;
    }
    this.editingJury.set(null);
    this.chosenClassId.set(null);
    this.chairId.set(null);
    this.memberIds.set([]);
    this.reason.set('');
    this.memberDropdownOpen.set(false);
    this.memberSearch.set('');
    this.formError.set(null);
    this.openDialog.set(true);

    forkJoin({
      cohorts: this.api.cohorts(year.id),
      jury: this.api.eligibleJury()
    }).subscribe({
      next: ({ cohorts, jury }) => {
        this.cohorts.set(cohorts);
        this.eligibleUsers.set(jury);
        const firstChair = jury.find((u) => u.canChair);
        if (firstChair && this.chairId() == null) {
          this.chairId.set(firstChair.id);
        }
      },
      error: (err) => this.formError.set(this.errorMessage(err, 'delib.err.openFailed'))
    });
  }

  openEditJuryDialog(session: DeliberationSession): void {
    if (session.status !== 'OUVERTE') {
      return;
    }
    this.openDialog.set(false);
    this.editingJury.set(session);
    this.chairId.set(session.chair?.userId ?? null);
    this.memberIds.set(session.members.map((m) => m.userId));
    this.memberDropdownOpen.set(false);
    this.memberSearch.set('');
    this.reason.set('');
    this.formError.set(null);

    this.api.eligibleJury(session.classId).subscribe({
      next: (jury) => this.eligibleUsers.set(jury),
      error: (err) => this.formError.set(this.errorMessage(err, 'delib.err.juryFailed'))
    });
  }

  closeDialogs(): void {
    if (this.saving()) {
      return;
    }
    this.openDialog.set(false);
    this.editingJury.set(null);
    this.memberDropdownOpen.set(false);
    this.memberSearch.set('');
    this.formError.set(null);
  }

  onChairChange(value: string | number | null): void {
    const id = value === '' || value == null ? null : Number(value);
    this.chairId.set(id);
    if (id != null) {
      this.memberIds.update((list) => list.filter((m) => m !== id));
    }
  }

  onCohortChange(value: string | number | null): void {
    const id = value === '' || value == null ? null : Number(value);
    this.chosenClassId.set(id);
    this.chairId.set(null);
    this.memberIds.set([]);
    this.memberDropdownOpen.set(false);
    this.memberSearch.set('');
    this.formError.set(null);
    if (id != null) {
      this.api.eligibleJury(id).subscribe({
        next: (jury) => {
          this.eligibleUsers.set(jury);
          const firstChair = jury.find((u) => u.canChair);
          if (firstChair && this.chairId() == null) {
            this.chairId.set(firstChair.id);
          }
        },
        error: (err) => this.formError.set(this.errorMessage(err, 'delib.err.openFailed'))
      });
    }
  }

  toggleMemberDropdown(): void {
    this.memberDropdownOpen.update((open) => !open);
    if (!this.memberDropdownOpen()) {
      this.memberSearch.set('');
    }
  }

  closeMemberDropdown(): void {
    this.memberDropdownOpen.set(false);
    this.memberSearch.set('');
  }

  removeMember(userId: number, event?: Event): void {
    event?.stopPropagation();
    this.memberIds.update((list) => list.filter((id) => id !== userId));
  }

  isMemberSelected(userId: number): boolean {
    return this.memberIds().includes(userId);
  }

  toggleMember(userId: number): void {
    if (userId === this.chairId()) {
      return;
    }
    this.memberIds.update((list) =>
      list.includes(userId) ? list.filter((id) => id !== userId) : [...list, userId]
    );
  }

  submitOpenSession(): void {
    const year = this.selectedYear();
    const cohort = this.selectedCohort();
    const chair = this.chairId();
    const members = this.memberIds();

    if (!year || !cohort) {
      this.formError.set(this.i18n.t('delib.err.cohortRequired'));
      return;
    }
    if (!cohort.activeRule) {
      this.formError.set(this.i18n.t('delib.err.noRule'));
      return;
    }
    if (chair == null) {
      this.formError.set(this.i18n.t('delib.err.chairRequired'));
      return;
    }
    if (members.length === 0) {
      this.formError.set(this.i18n.t('delib.err.membersRequired'));
      return;
    }

    this.saving.set(true);
    this.formError.set(null);
    this.api
      .openSession({
        academicYearId: year.id,
        classId: cohort.classId,
        chairId: chair,
        memberIds: members,
        reason: this.reason()
      })
      .subscribe({
        next: (created) => {
          this.saving.set(false);
          this.openDialog.set(false);
          this.sessions.update((list) => [created, ...list]);
          this.showToast(this.i18n.t('delib.toast.opened', { cohort: created.classLabel ?? created.programmeLabel }));
        },
        error: (err) => {
          this.saving.set(false);
          this.formError.set(this.errorMessage(err, 'delib.err.openFailed'));
        }
      });
  }

  submitUpdateJury(): void {
    const session = this.editingJury();
    const chair = this.chairId();
    const members = this.memberIds();
    if (!session) {
      return;
    }
    if (chair == null) {
      this.formError.set(this.i18n.t('delib.err.chairRequired'));
      return;
    }
    if (members.length === 0) {
      this.formError.set(this.i18n.t('delib.err.membersRequired'));
      return;
    }

    this.saving.set(true);
    this.formError.set(null);
    this.api
      .updateJury(session.id, { chairId: chair, memberIds: members, reason: this.reason() })
      .subscribe({
        next: (updated) => {
          this.saving.set(false);
          this.editingJury.set(null);
          this.sessions.update((list) => list.map((s) => (s.id === updated.id ? updated : s)));
          if (this.detail()?.id === updated.id) {
            this.detail.set(updated);
            this.loadHistory(updated.id);
          }
          this.showToast(this.i18n.t('delib.toast.juryUpdated', { cohort: updated.classLabel ?? updated.programmeLabel }));
        },
        error: (err) => {
          this.saving.set(false);
          this.formError.set(this.errorMessage(err, 'delib.err.juryFailed'));
        }
      });
  }

  // ---- detail side pane

  openDetail(session: DeliberationSession): void {
    this.detail.set(session);
    this.loadHistory(session.id);
  }

  closeDetail(): void {
    this.detail.set(null);
    this.history.set(null);
    this.historyFailed.set(false);
  }

  private loadHistory(id: number): void {
    this.history.set(null);
    this.historyFailed.set(false);
    this.api.history(id).subscribe({
      next: (lines) => this.history.set(lines),
      error: () => this.historyFailed.set(true)
    });
  }

  onEscape(): void {
    if (this.memberDropdownOpen()) {
      this.closeMemberDropdown();
    } else if (this.openDialog() || this.editingJury()) {
      this.closeDialogs();
    } else if (this.detail()) {
      this.closeDetail();
    }
  }

  // ---- formatting helpers

  statusClass(status: DeliberationStatus): string {
    switch (status) {
      case 'OUVERTE':
        return 'green';
      case 'PRE_DELIBEREE':
      case 'CLOTUREE':
        return 'blue';
      case 'EN_RATTRAPAGE':
      case 'ROUVERTE':
        return 'amber';
      default:
        return '';
    }
  }

  sessionsCountLabel(count: number): string {
    return this.i18n.plural('delib.countPlural', count);
  }

  memberLabel(count: number): string {
    return this.i18n.plural('delib.membersCount', count);
  }

  cycleDisplay(code: string, fallback: string): string {
    return this.labelOrKey(`struct.cycle.${code}`, fallback);
  }

  labelOrKey(key: string, fallback: string): string {
    const translated = this.i18n.t(key);
    return translated === key ? fallback : translated;
  }

  when(iso: string): string {
    return new Date(iso).toLocaleString(this.i18n.locale(), { dateStyle: 'medium', timeStyle: 'short' });
  }

  private errorMessage(err: unknown, fallbackKey: string): string {
    if (err instanceof HttpErrorResponse && err.error?.message) {
      return String(err.error.message);
    }
    return this.i18n.t(fallbackKey);
  }

  private showToast(message: string): void {
    clearTimeout(this.toastTimer);
    this.toast.set(message);
    this.toastTimer = setTimeout(() => this.toast.set(null), 4000);
  }
}
