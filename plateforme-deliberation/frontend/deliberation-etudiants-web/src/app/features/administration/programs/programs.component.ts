import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { AcademicStructureApi } from '../../../core/api/academic-structure.api';
import { SCHOOL_COLOR_TOKENS } from '../../../core/config/school-colors';
import { fold } from '../../../core/i18n/fold';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import {
  CohortRecord,
  CycleOption,
  LevelOption,
  ProgrammeOption,
  SchoolOption,
  SpecialisationOption
} from '../../../core/models/academic-structure.model';
import { SchoolColor } from '../../../core/models/school.model';
import { SchoolContextService } from '../../../core/services/school-context.service';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { SelectComponent, SelectOption } from '../../../shared/components/select/select.component';
import { PortalDirective } from '../../../shared/directives/portal.directive';

type DialogMode = 'cohort' | 'cycle' | 'programme' | 'specialisation' | 'level' | null;
type DeleteTarget =
  | { kind: 'cohort'; id: number; label: string }
  | { kind: 'cycle'; id: number; label: string }
  | { kind: 'programme'; id: number; label: string }
  | { kind: 'specialisation'; id: number; label: string }
  | { kind: 'level'; id: number; label: string };

/**
 * Admin CRUD for programmes, specialisations, levels and cohorts (classes) (PB-11 / PB-64).
 * Follows the currently active school selected in the top bar.
 */
@Component({
  selector: 'app-programs',
  imports: [FormsModule, RouterLink, IconComponent, SelectComponent, TranslatePipe, PortalDirective],
  templateUrl: './programs.component.html',
  styleUrl: './programs.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'onEscape()' }
})
export class ProgramsComponent {
  private readonly api = inject(AcademicStructureApi);
  readonly schoolContext = inject(SchoolContextService);
  readonly i18n = inject(I18nService);

  readonly loading = signal(true);
  readonly loadFailed = signal(false);

  readonly activeSchool = signal<SchoolOption | null>(null);
  readonly cycles = signal<CycleOption[]>([]);
  readonly programmes = signal<ProgrammeOption[]>([]);
  readonly specialisations = signal<SpecialisationOption[]>([]);
  readonly levels = signal<LevelOption[]>([]);
  readonly cohorts = signal<CohortRecord[]>([]);

  // ---- cohorts search, filter & pagination
  readonly cohortSearch = signal('');
  readonly cycleFilter = signal('');
  readonly pageIndex = signal(0);
  readonly pageSize = signal(10);
  readonly pageSizeOptions: SelectOption[] = [
    { value: '10', label: '10' },
    { value: '25', label: '25' },
    { value: '50', label: '50' },
    { value: '100', label: '100' }
  ];

  readonly cycleFilterOptions = computed<SelectOption[]>(() => [
    { value: '', label: this.i18n.t('struct.filter.allCycles') },
    ...this.cycles().map((c) => ({ value: String(c.id), label: this.cycleDisplay(c), badge: c.code }))
  ]);

  readonly filteredCohorts = computed(() => {
    const q = fold(this.cohortSearch());
    const cy = this.cycleFilter();
    return this.cohorts().filter((c) => {
      if (cy && String(c.cycleId) !== cy) {
        return false;
      }
      if (!q) {
        return true;
      }
      const text = fold(
        `${c.label} ${this.cohortCycleDisplay(c)} ${c.programmeLabel ?? ''} ${c.specialisationLabel ?? ''} ${this.levelDisplay(c.level)}`
      );
      return text.includes(q);
    });
  });

  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.filteredCohorts().length / this.pageSize())));
  readonly safePage = computed(() => Math.min(this.pageIndex(), this.totalPages() - 1));
  readonly pagedCohorts = computed(() => {
    const start = this.safePage() * this.pageSize();
    return this.filteredCohorts().slice(start, start + this.pageSize());
  });
  readonly rangeFrom = computed(() => (this.filteredCohorts().length === 0 ? 0 : this.safePage() * this.pageSize() + 1));
  readonly rangeTo = computed(() => Math.min(this.filteredCohorts().length, (this.safePage() + 1) * this.pageSize()));

  // ---- styled dropdown options for dialogs
  readonly programmeSelectOptions = computed<SelectOption[]>(() =>
    this.programmes().map((p) => ({ value: String(p.id), label: p.label }))
  );
  readonly cycleSelectOptions = computed<SelectOption[]>(() =>
    this.cycles().map((c) => ({ value: String(c.id), label: this.cycleDisplay(c), badge: c.code }))
  );
  readonly levelSelectOptions = computed<SelectOption[]>(() =>
    this.levels().map((l) => ({ value: String(l.number), label: l.label, badge: `#${l.number}` }))
  );
  readonly specSelectOptions = computed<SelectOption[]>(() => [
    { value: '', label: this.i18n.t('struct.none') },
    ...this.cohortSpecOptions().map((s) => ({ value: String(s.id), label: s.label }))
  ]);

  // ---- create/edit modal state
  readonly dialog = signal<DialogMode>(null);
  readonly editingId = signal<number | null>(null);
  readonly saving = signal(false);
  readonly formError = signal<string | null>(null);

  // cycle form
  readonly cycleLabel = signal('');

  // programme form
  readonly progLabel = signal('');

  // specialisation form
  readonly specProgrammeId = signal<number | null>(null);
  readonly specLabel = signal('');

  // level form
  readonly levelNumber = signal<number>(1);
  readonly levelLabel = signal('');

  // cohort form
  readonly cohortLabel = signal('');
  readonly cohortCycleId = signal<number | null>(null);
  readonly cohortProgrammeId = signal<number | null>(null);
  readonly cohortSpecId = signal<number | null>(null);
  readonly cohortLevel = signal<number>(1);

  readonly cohortSpecOptions = computed(() => {
    const progId = this.cohortProgrammeId();
    if (!progId) {
      return [];
    }
    return this.specialisations().filter((s) => s.programmeId === progId);
  });

  readonly canCreateCohort = computed(
    () => !!this.activeSchool() && this.cycles().length > 0 && this.programmes().length > 0 && this.levels().length > 0
  );

  // ---- delete confirmation state
  readonly deleteTarget = signal<DeleteTarget | null>(null);
  readonly deleteError = signal<string | null>(null);
  readonly deleting = signal(false);

  // ---- toast
  readonly toast = signal<string | null>(null);
  private toastTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    effect(() => {
      const code = this.schoolContext.currentSchool()?.code;
      this.load(code);
    });
  }

  load(schoolCode: string | undefined = this.schoolContext.currentSchool()?.code): void {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.api.getStructure(schoolCode).subscribe({
      next: (data) => {
        this.activeSchool.set(data.schools[0] ?? null);
        this.cycles.set(data.cycles);
        this.programmes.set(data.programmes);
        this.specialisations.set(data.specialisations);
        this.levels.set(data.levels ?? []);
        this.cohorts.set(data.cohorts);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.loadFailed.set(true);
      }
    });
  }

  swatchOf(color: SchoolColor): string {
    return SCHOOL_COLOR_TOKENS[color]?.swatch ?? SCHOOL_COLOR_TOKENS.BLUE.swatch;
  }

  selectSchool(schoolId: number): void {
    this.pageIndex.set(0);
    this.cohortSearch.set('');
    this.cycleFilter.set('');
    this.schoolContext.select(schoolId);
  }

  onCohortSearch(value: string): void {
    this.cohortSearch.set(value);
    this.pageIndex.set(0);
  }

  onCycleFilter(value: string): void {
    this.cycleFilter.set(value);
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

  // ---- Cycle create/edit

  openCreateCycle(): void {
    this.editingId.set(null);
    this.cycleLabel.set('');
    this.formError.set(null);
    this.dialog.set('cycle');
  }

  openEditCycle(c: CycleOption): void {
    this.editingId.set(c.id);
    this.cycleLabel.set(c.label);
    this.formError.set(null);
    this.dialog.set('cycle');
  }

  submitCycle(): void {
    const school = this.activeSchool();
    const label = this.cycleLabel().trim();
    const id = this.editingId();
    if (!school || !label) {
      this.formError.set(this.i18n.t('struct.err.nameRequired'));
      return;
    }
    this.saving.set(true);
    this.formError.set(null);
    const request$ = id == null ? this.api.createCycle(school.id, label) : this.api.updateCycle(id, label);
    request$.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.dialog.set(null);
        this.editingId.set(null);
        this.load();
        const key = id == null ? 'struct.toast.cycleCreated' : 'struct.toast.cycleUpdated';
        this.showToast(this.i18n.t(key, { name: saved.label }));
      },
      error: (err) => {
        this.saving.set(false);
        this.formError.set(this.errorMessage(err, 'struct.err.saveFailed'));
      }
    });
  }

  // ---- Programme create/edit

  openCreateProgramme(): void {
    this.editingId.set(null);
    this.progLabel.set('');
    this.formError.set(null);
    this.dialog.set('programme');
  }

  openEditProgramme(p: ProgrammeOption): void {
    this.editingId.set(p.id);
    this.progLabel.set(p.label);
    this.formError.set(null);
    this.dialog.set('programme');
  }

  submitProgramme(): void {
    const school = this.activeSchool();
    const label = this.progLabel().trim();
    const id = this.editingId();
    if (!school || !label) {
      this.formError.set(this.i18n.t('struct.err.nameRequired'));
      return;
    }
    this.saving.set(true);
    this.formError.set(null);
    const request$ = id == null ? this.api.createProgramme(school.id, label) : this.api.updateProgramme(id, label);
    request$.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.dialog.set(null);
        this.editingId.set(null);
        this.load();
        const key = id == null ? 'struct.toast.programmeCreated' : 'struct.toast.programmeUpdated';
        this.showToast(this.i18n.t(key, { name: saved.label }));
      },
      error: (err) => {
        this.saving.set(false);
        this.formError.set(this.errorMessage(err, 'struct.err.saveFailed'));
      }
    });
  }

  // ---- Specialisation create/edit

  openCreateSpecialisation(): void {
    this.editingId.set(null);
    this.specLabel.set('');
    this.specProgrammeId.set(this.programmes()[0]?.id ?? null);
    this.formError.set(null);
    this.dialog.set('specialisation');
  }

  openEditSpecialisation(s: SpecialisationOption): void {
    this.editingId.set(s.id);
    this.specLabel.set(s.label);
    this.specProgrammeId.set(s.programmeId);
    this.formError.set(null);
    this.dialog.set('specialisation');
  }

  submitSpecialisation(): void {
    const programmeId = this.specProgrammeId();
    const label = this.specLabel().trim();
    const id = this.editingId();
    if (!programmeId || !label) {
      this.formError.set(this.i18n.t('struct.err.specRequired'));
      return;
    }
    this.saving.set(true);
    this.formError.set(null);
    const request$ =
      id == null
        ? this.api.createSpecialisation(programmeId, label)
        : this.api.updateSpecialisation(id, programmeId, label);
    request$.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.dialog.set(null);
        this.editingId.set(null);
        this.load();
        const key = id == null ? 'struct.toast.specCreated' : 'struct.toast.specUpdated';
        this.showToast(this.i18n.t(key, { name: saved.label }));
      },
      error: (err) => {
        this.saving.set(false);
        this.formError.set(this.errorMessage(err, 'struct.err.saveFailed'));
      }
    });
  }

  // ---- Level create/edit

  openCreateLevel(): void {
    const nextNum = this.levels().reduce((max, l) => Math.max(max, l.number), 0) + 1;
    this.editingId.set(null);
    this.levelNumber.set(nextNum);
    this.levelLabel.set(`Level ${nextNum}`);
    this.formError.set(null);
    this.dialog.set('level');
  }

  openEditLevel(l: LevelOption): void {
    this.editingId.set(l.id);
    this.levelNumber.set(l.number);
    this.levelLabel.set(l.label);
    this.formError.set(null);
    this.dialog.set('level');
  }

  submitLevel(): void {
    const school = this.activeSchool();
    const num = Number(this.levelNumber());
    const label = this.levelLabel().trim();
    const id = this.editingId();
    if (!school || !label || !Number.isInteger(num) || num < 1) {
      this.formError.set(this.i18n.t('struct.err.levelRequired'));
      return;
    }
    this.saving.set(true);
    this.formError.set(null);
    const request$ =
      id == null ? this.api.createLevel(school.id, num, label) : this.api.updateLevel(id, num, label);
    request$.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.dialog.set(null);
        this.editingId.set(null);
        this.load();
        const key = id == null ? 'struct.toast.levelCreated' : 'struct.toast.levelUpdated';
        this.showToast(this.i18n.t(key, { name: saved.label }));
      },
      error: (err) => {
        this.saving.set(false);
        this.formError.set(this.errorMessage(err, 'struct.err.saveFailed'));
      }
    });
  }

  // ---- Cohort create/edit

  openCreateCohort(): void {
    this.editingId.set(null);
    this.cohortLabel.set('');
    this.cohortCycleId.set(this.cycles()[0]?.id ?? null);
    this.cohortProgrammeId.set(this.programmes()[0]?.id ?? null);
    this.cohortSpecId.set(null);
    this.cohortLevel.set(this.levels()[0]?.number ?? 1);
    this.formError.set(null);
    this.dialog.set('cohort');
  }

  openEditCohort(c: CohortRecord): void {
    this.editingId.set(c.id);
    this.cohortLabel.set(c.label);
    this.cohortCycleId.set(c.cycleId);
    this.cohortProgrammeId.set(c.programmeId);
    this.cohortSpecId.set(c.specialisationId);
    this.cohortLevel.set(c.level);
    this.formError.set(null);
    this.dialog.set('cohort');
  }

  onCohortProgrammeChange(value: string | number | null): void {
    const id = value === '' || value == null ? null : Number(value);
    this.cohortProgrammeId.set(id);
    this.cohortSpecId.set(null);
  }

  submitCohort(): void {
    const label = this.cohortLabel().trim();
    const cycleId = this.cohortCycleId();
    const programmeId = this.cohortProgrammeId();
    const level = Number(this.cohortLevel());
    const id = this.editingId();
    if (!label || !cycleId || !programmeId || !Number.isInteger(level) || level < 1) {
      this.formError.set(this.i18n.t('struct.err.cohortRequired'));
      return;
    }
    this.saving.set(true);
    this.formError.set(null);
    const payload = {
      label,
      cycleId,
      programmeId,
      specialisationId: this.cohortSpecId(),
      level
    };
    const request$ = id == null ? this.api.createCohort(payload) : this.api.updateCohort(id, payload);
    request$.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.dialog.set(null);
        this.editingId.set(null);
        this.load();
        const key = id == null ? 'struct.toast.cohortCreated' : 'struct.toast.cohortUpdated';
        this.showToast(this.i18n.t(key, { name: saved.label }));
      },
      error: (err) => {
        this.saving.set(false);
        this.formError.set(this.errorMessage(err, 'struct.err.saveFailed'));
      }
    });
  }

  // ---- Delete confirmation

  askDelete(kind: DeleteTarget['kind'], id: number, label: string): void {
    this.deleteTarget.set({ kind, id, label });
    this.deleteError.set(null);
  }

  closeDelete(): void {
    if (this.deleting()) {
      return;
    }
    this.deleteTarget.set(null);
    this.deleteError.set(null);
  }

  confirmDelete(): void {
    const target = this.deleteTarget();
    if (!target) {
      return;
    }
    this.deleting.set(true);
    this.deleteError.set(null);
    const request$ =
      target.kind === 'cohort'
        ? this.api.deleteCohort(target.id)
        : target.kind === 'cycle'
          ? this.api.deleteCycle(target.id)
          : target.kind === 'programme'
            ? this.api.deleteProgramme(target.id)
            : target.kind === 'level'
              ? this.api.deleteLevel(target.id)
              : this.api.deleteSpecialisation(target.id);

    request$.subscribe({
      next: () => {
        this.deleting.set(false);
        this.deleteTarget.set(null);
        this.load();
        this.showToast(this.i18n.t('struct.toast.deleted', { name: target.label }));
      },
      error: (err) => {
        this.deleting.set(false);
        this.deleteError.set(this.errorMessage(err, 'struct.err.deleteFailed'));
      }
    });
  }

  // ---- Dialog helpers

  closeDialog(): void {
    if (this.saving()) {
      return;
    }
    this.dialog.set(null);
    this.editingId.set(null);
    this.formError.set(null);
  }

  onEscape(): void {
    if (this.deleteTarget()) {
      this.closeDelete();
    } else if (this.dialog()) {
      this.closeDialog();
    }
  }

  /** Localises common default cycle labels when the UI language is English. */
  cycleDisplay(cycle: { code: string; label: string }): string {
    const key = `struct.cycle.${cycle.code}`;
    const translated = this.i18n.t(key);
    return translated === key ? cycle.label : translated;
  }

  cohortCycleDisplay(c: CohortRecord): string {
    return this.cycleDisplay({ code: c.cycleCode, label: c.cycleLabel });
  }

  levelDisplay(num: number): string {
    const found = this.levels().find((l) => l.number === num);
    return found ? found.label : this.i18n.t('delib.level', { n: num });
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
