import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { AcademicStructureApi } from '../../../core/api/academic-structure.api';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import {
  CohortRecord,
  CurriculumSemester,
  CycleOption,
  LevelOption,
  ProgrammeOption,
  SchoolOption,
  SpecialisationOption
} from '../../../core/models/academic-structure.model';
import { ThemeService } from '../../../core/services/theme.service';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';
import { PortalDirective } from '../../../shared/directives/portal.directive';

type DialogMode = 'cohort' | 'programme' | 'specialisation' | 'level' | 'cycle' | 'semester' | null;
type DeleteTarget =
  | { kind: 'cycle'; id: number; label: string }
  | { kind: 'cohort'; id: number; label: string }
  | { kind: 'programme'; id: number; label: string }
  | { kind: 'specialisation'; id: number; label: string }
  | { kind: 'level'; id: number; label: string };

/**
 * Admin CRUD for cycles, programmes, specialisations, levels, curriculum semesters (S1 to S10, renamed here) and
 * cohorts (classes) (PB-11 slice).
 * Strictly scoped to the active school workspace (e.g., SJI only on the SJI dashboard).
 */
@Component({
  selector: 'app-programs',
  imports: [FormsModule, PageHeaderComponent, IconComponent, TranslatePipe, PortalDirective],
  templateUrl: './programs.component.html',
  styleUrl: './programs.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'onEscape()' }
})
export class ProgramsComponent {
  private readonly api = inject(AcademicStructureApi);
  private readonly theme = inject(ThemeService);
  readonly i18n = inject(I18nService);

  readonly loading = signal(true);
  readonly loadFailed = signal(false);

  readonly activeSchool = signal<SchoolOption | null>(null);
  readonly cycles = signal<CycleOption[]>([]);
  readonly programmes = signal<ProgrammeOption[]>([]);
  readonly specialisations = signal<SpecialisationOption[]>([]);
  readonly levels = signal<LevelOption[]>([]);
  readonly cohorts = signal<CohortRecord[]>([]);
  readonly semesters = signal<CurriculumSemester[]>([]);
  /** The semesters grouped by level, in level order: one card per level with its two semesters. */
  readonly semesterGroups = computed(() => {
    const groups = new Map<number, { levelId: number; levelLabel: string; levelNumber: number; items: CurriculumSemester[] }>();
    for (const s of this.semesters()) {
      const group = groups.get(s.levelId) ?? {
        levelId: s.levelId,
        levelLabel: s.levelLabel,
        levelNumber: s.levelNumber,
        items: []
      };
      group.items.push(s);
      groups.set(s.levelId, group);
    }
    return [...groups.values()].sort((a, b) => a.levelNumber - b.levelNumber);
  });

  // ---- create/edit modal state
  readonly dialog = signal<DialogMode>(null);
  readonly editingId = signal<number | null>(null);
  readonly saving = signal(false);
  readonly formError = signal<string | null>(null);

  // cycle form
  readonly cycleCode = signal('');
  readonly cycleLabel = signal('');

  // curriculum semester form (rename only: the number and the level are fixed)
  readonly semesterLabel = signal('');
  readonly semesterNumber = signal<number>(1);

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

  // ---- delete confirmation state
  readonly deleteTarget = signal<DeleteTarget | null>(null);
  readonly deleteError = signal<string | null>(null);
  readonly deleting = signal(false);

  // ---- toast
  readonly toast = signal<string | null>(null);
  private toastTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadFailed.set(false);
    const schoolCode = this.theme.schoolTag();
    this.api.getStructure(schoolCode).subscribe({
      next: (data) => {
        this.activeSchool.set(data.schools[0] ?? null);
        this.cycles.set(data.cycles);
        this.programmes.set(data.programmes);
        this.specialisations.set(data.specialisations);
        this.levels.set(data.levels ?? []);
        this.cohorts.set(data.cohorts);
        this.semesters.set(data.semesters ?? []);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.loadFailed.set(true);
      }
    });
  }

  // ---- Cycle create/edit

  openCreateCycle(): void {
    this.editingId.set(null);
    this.cycleCode.set('');
    this.cycleLabel.set('');
    this.formError.set(null);
    this.dialog.set('cycle');
  }

  openEditCycle(c: CycleOption): void {
    this.editingId.set(c.id);
    this.cycleCode.set(c.code);
    this.cycleLabel.set(c.label);
    this.formError.set(null);
    this.dialog.set('cycle');
  }

  submitCycle(): void {
    const school = this.activeSchool();
    const code = this.cycleCode().trim().toUpperCase();
    const label = this.cycleLabel().trim();
    const id = this.editingId();
    if (!school || !label || !/^[A-Z0-9_-]{1,20}$/.test(code)) {
      this.formError.set(this.i18n.t('struct.err.cycleRequired'));
      return;
    }
    this.saving.set(true);
    this.formError.set(null);
    const request$ = id == null ? this.api.createCycle(school.id, code, label) : this.api.updateCycle(id, code, label);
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

  // ---- Curriculum semester rename (S1 to S10)

  openEditSemester(s: CurriculumSemester): void {
    this.editingId.set(s.id);
    this.semesterLabel.set(s.label);
    this.semesterNumber.set(s.number);
    this.formError.set(null);
    this.dialog.set('semester');
  }

  submitSemester(): void {
    const label = this.semesterLabel().trim();
    const id = this.editingId();
    if (id == null || !label) {
      this.formError.set(this.i18n.t('struct.err.nameRequired'));
      return;
    }
    this.saving.set(true);
    this.formError.set(null);
    this.api.updateCurriculumSemester(id, label).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.dialog.set(null);
        this.editingId.set(null);
        this.load();
        this.showToast(this.i18n.t('struct.toast.semesterUpdated', { name: saved.label }));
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
    if (!label || !cycleId || !programmeId || !Number.isInteger(level) || level < 1 || level > 5) {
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
