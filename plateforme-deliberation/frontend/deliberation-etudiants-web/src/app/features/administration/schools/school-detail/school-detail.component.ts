import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';

import { AcademicStructureApi } from '../../../../core/api/academic-structure.api';
import { SchoolApi } from '../../../../core/api/school.api';
import { UserAdminApi } from '../../../../core/api/user-admin.api';
import { ACCESS } from '../../../../core/config/access.config';
import { SCHOOL_COLOR_TOKENS } from '../../../../core/config/school-colors';
import { fold } from '../../../../core/i18n/fold';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { RoleNamePipe } from '../../../../core/i18n/role-name.pipe';
import { TranslatePipe } from '../../../../core/i18n/t.pipe';
import { AcademicStructure } from '../../../../core/models/academic-structure.model';
import { SchoolColor, SchoolInfo } from '../../../../core/models/school.model';
import { UserAccount } from '../../../../core/models/user-account.model';
import { AuthService } from '../../../../core/services/auth.service';
import { SchoolContextService } from '../../../../core/services/school-context.service';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { SelectComponent, SelectOption } from '../../../../shared/components/select/select.component';

/**
 * Full detail page for one school (/administration/schools/:id):
 * settings, contacts, academic structure (cycles, programmes, specialisations, levels, cohorts),
 * and accounts belonging to this school.
 */
@Component({
  selector: 'app-school-detail',
  imports: [FormsModule, RouterLink, IconComponent, SelectComponent, TranslatePipe, RoleNamePipe],
  templateUrl: './school-detail.component.html',
  styleUrl: './school-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SchoolDetailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly schoolApi = inject(SchoolApi);
  private readonly structureApi = inject(AcademicStructureApi);
  private readonly userApi = inject(UserAdminApi);
  private readonly schoolContext = inject(SchoolContextService);
  private readonly auth = inject(AuthService);
  readonly i18n = inject(I18nService);

  readonly canManageProgrammes = this.auth.can(ACCESS.referenceData);
  readonly canManageUsers = this.auth.can(ACCESS.users);

  readonly loading = signal(true);
  readonly school = signal<SchoolInfo | null>(null);
  readonly structure = signal<AcademicStructure | null>(null);
  readonly accounts = signal<UserAccount[]>([]);

  readonly pageSizeOptions: SelectOption[] = [
    { value: '10', label: '10' },
    { value: '25', label: '25' },
    { value: '50', label: '50' },
    { value: '100', label: '100' }
  ];

  // ---- Cohorts search & pagination
  readonly cohortSearch = signal('');
  readonly cohortPage = signal(0);
  readonly cohortPageSize = signal(10);

  readonly filteredCohorts = computed(() => {
    const q = fold(this.cohortSearch());
    const list = this.structure()?.cohorts ?? [];
    if (!q) {
      return list;
    }
    return list.filter((c) =>
      fold(`${c.label} ${c.cycleLabel} ${c.programmeLabel ?? ''} ${c.specialisationLabel ?? ''} level ${c.level} niveau ${c.level}`).includes(q)
    );
  });
  readonly cohortTotalPages = computed(() => Math.max(1, Math.ceil(this.filteredCohorts().length / this.cohortPageSize())));
  readonly cohortSafePage = computed(() => Math.min(this.cohortPage(), this.cohortTotalPages() - 1));
  readonly pagedCohorts = computed(() => {
    const start = this.cohortSafePage() * this.cohortPageSize();
    return this.filteredCohorts().slice(start, start + this.cohortPageSize());
  });
  readonly cohortFrom = computed(() => (this.filteredCohorts().length === 0 ? 0 : this.cohortSafePage() * this.cohortPageSize() + 1));
  readonly cohortTo = computed(() => Math.min(this.filteredCohorts().length, (this.cohortSafePage() + 1) * this.cohortPageSize()));

  // ---- Accounts search & pagination
  readonly accountSearch = signal('');
  readonly accountPage = signal(0);
  readonly accountPageSize = signal(10);

  readonly filteredAccounts = computed(() => {
    const q = fold(this.accountSearch());
    const list = this.accounts();
    if (!q) {
      return list;
    }
    return list.filter((u) => fold(`${u.firstName} ${u.lastName} ${u.email} ${u.roles.join(' ')}`).includes(q));
  });
  readonly accountTotalPages = computed(() => Math.max(1, Math.ceil(this.filteredAccounts().length / this.accountPageSize())));
  readonly accountSafePage = computed(() => Math.min(this.accountPage(), this.accountTotalPages() - 1));
  readonly pagedAccounts = computed(() => {
    const start = this.accountSafePage() * this.accountPageSize();
    return this.filteredAccounts().slice(start, start + this.accountPageSize());
  });
  readonly accountFrom = computed(() => (this.filteredAccounts().length === 0 ? 0 : this.accountSafePage() * this.accountPageSize() + 1));
  readonly accountTo = computed(() => Math.min(this.filteredAccounts().length, (this.accountSafePage() + 1) * this.accountPageSize()));

  constructor() {
    const idParam = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isInteger(idParam) || idParam <= 0) {
      this.loading.set(false);
      return;
    }
    this.load(idParam);
  }

  private load(id: number): void {
    this.loading.set(true);
    this.schoolApi.list().subscribe({
      next: (list) => {
        const found = list.find((s) => s.id === id) ?? null;
        this.school.set(found);
        if (!found) {
          this.loading.set(false);
          return;
        }
        const structure$ = this.canManageProgrammes
          ? this.structureApi.getStructure(found.code).pipe(catchError(() => of(null)))
          : of(null);
        const users$ = this.canManageUsers
          ? this.userApi.search({ q: '', role: '', status: '', school: found.code, page: 0, size: 100 }).pipe(catchError(() => of(null)))
          : of(null);
        forkJoin({ structure: structure$, users: users$ }).subscribe({
          next: ({ structure, users }) => {
            this.structure.set(structure);
            this.accounts.set(users?.users ?? []);
            this.loading.set(false);
          },
          error: () => this.loading.set(false)
        });
      },
      error: () => this.loading.set(false)
    });
  }

  swatchOf(color: SchoolColor): string {
    return SCHOOL_COLOR_TOKENS[color]?.swatch ?? SCHOOL_COLOR_TOKENS.BLUE.swatch;
  }

  initialsOf(school: SchoolInfo): string {
    return (school.code.trim() || school.label.trim()).slice(0, 3).toUpperCase();
  }

  userInitials(u: UserAccount): string {
    return ((u.firstName[0] ?? '') + (u.lastName[0] ?? '')).toUpperCase();
  }

  cycleDisplay(code: string, label: string): string {
    const key = `struct.cycle.${code}`;
    const translated = this.i18n.t(key);
    return translated === key ? label : translated;
  }

  openProgrammes(): void {
    const s = this.school();
    if (s) {
      this.schoolContext.select(s.id);
    }
    void this.router.navigateByUrl('/administration/programmes');
  }

  setCohortPageSize(value: string): void {
    const n = Number(value);
    if (Number.isInteger(n) && n > 0) {
      this.cohortPageSize.set(n);
      this.cohortPage.set(0);
    }
  }

  setAccountPageSize(value: string): void {
    const n = Number(value);
    if (Number.isInteger(n) && n > 0) {
      this.accountPageSize.set(n);
      this.accountPage.set(0);
    }
  }
}
