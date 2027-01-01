import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { EMPTY, Observable, Subject, catchError, map, switchMap } from 'rxjs';

import { ProfileApi } from '../../../core/api/profile.api';
import { RoleApi } from '../../../core/api/role.api';
import { UserAdminApi, UserFigures, UserStatusFilter } from '../../../core/api/user-admin.api';
import { ACCESS } from '../../../core/config/access.config';
import { I18nService, TranslateParams } from '../../../core/i18n/i18n.service';
import { roleName } from '../../../core/i18n/role-name.pipe';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { RoleInfo } from '../../../core/models/role-info.model';
import { Role } from '../../../core/models/role.model';
import { SchoolCode } from '../../../core/models/school.model';
import {
  CreatedAccount,
  UserAccount,
  UserAccountDraft,
  UserImportPreview
} from '../../../core/models/user-account.model';
import { AuthService } from '../../../core/services/auth.service';
import { SchoolContextService } from '../../../core/services/school-context.service';
import { PortalDirective } from '../../../shared/directives/portal.directive';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { MultiSelectComponent } from '../../../shared/components/multi-select/multi-select.component';
import { SelectComponent, SelectOption } from '../../../shared/components/select/select.component';

/** Look of the default roles, as in the mock-up: chip colour, icon and colour of the "Roles and rights" card. Any other role is plain. */
const ROLE_LOOK: Record<string, { chip: string; icon: string; card: string } | undefined> = {
  ADMIN: { chip: 'n', icon: 'sl', card: 'n' },
  GESTIONNAIRE: { chip: 'b', icon: 'fchk', card: '' },
  JURY: { chip: 'b', icon: 'gavel', card: '' },
  PRESIDENT: { chip: 'a', icon: 'shield', card: 'c' },
  AUDITEUR: { chip: '', icon: 'eye', card: 's' }
};

/** Templates of the import (UC-03): first name, last name, e-mail, roles, schools. */
export const IMPORT_TEMPLATE_URL = 'assets/templates/users-import-template.xlsx';
export const IMPORT_TEMPLATE_CSV_URL = 'assets/templates/users-import-template.csv';

type FormField = 'firstName' | 'lastName' | 'email' | 'roles' | 'schools';

/** An action waiting for the Administrator's confirmation. */
export interface PendingAction {
  action: 'delete' | 'reset' | 'deactivate';
  user: UserAccount;
}

/**
 * Users and roles (UC-03, PB-04).
 * A person can hold one or more roles (web and/or mobile) and belong to one or more schools among the administrator's
 * schools (the single Administrator account keeps its role and serves every school). People sign in with their e-mail.
 * A new, imported or reset account gets a random temporary password that the backend e-mails to the person: it is never
 * shown here (A3). The administrator only sees whether the e-mail left; if not, he or she resets the password again.
 * The list is paged and filtered by the backend (q, role, ecole, actif); the cards come from GET /dashboard.
 */
@Component({
  selector: 'app-users',
  imports: [
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    IconComponent,
    SelectComponent,
    MultiSelectComponent,
    TranslatePipe,
    PortalDirective
  ],
  templateUrl: './users.component.html',
  styleUrl: './users.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closeDialog(); closeImport(); pending.set(null)' }
})
export class UsersComponent {
  private readonly api = inject(UserAdminApi);
  private readonly roleApi = inject(RoleApi);
  private readonly profileApi = inject(ProfileApi);
  private readonly schoolContext = inject(SchoolContextService);
  private readonly fb = inject(FormBuilder);
  private readonly document = inject(DOCUMENT);
  readonly i18n = inject(I18nService);
  private readonly table = viewChild<ElementRef<HTMLElement>>('table');
  private readonly firstField = viewChild<ElementRef<HTMLInputElement>>('firstField');

  /** The roles as they are in the database: the default ones and those of the administrator's schools. */
  readonly roles = signal<RoleInfo[]>([]);
  readonly activeRoles = computed(() => this.roles().filter((r) => r.active));
  /** The link to the Roles page, for who may open it. */
  readonly managesRoles = inject(AuthService).can(ACCESS.roles);
  /** Schools of the signed-in administrator: the only ones he or she can give to an account (A3). */
  private readonly mySchools = signal<SchoolCode[] | null>(null);
  readonly schools = computed<[SchoolCode, string][]>(() => {
    const context = this.schoolContext.schools();
    if (context.length > 0) {
      return context.map((s) => [s.code, s.label] as [SchoolCode, string]);
    }
    return (this.mySchools() ?? []).map((code) => [code, code] as [SchoolCode, string]);
  });
  readonly templateUrl = IMPORT_TEMPLATE_URL;
  readonly templateCsvUrl = IMPORT_TEMPLATE_CSV_URL;

  // ---- list state (current page only; filters and paging are applied by the backend)
  readonly users = signal<UserAccount[]>([]);
  /** Accounts matching the filters, all pages together. */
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

  readonly roleFilterOptions = computed<SelectOption[]>(() => [
    { value: '', label: this.i18n.t('users.filter.allRoles') },
    ...this.roles().map((r) => ({ value: r.code, label: this.nameOf(r) }))
  ]);
  readonly schoolFilterOptions = computed<SelectOption[]>(() => [
    { value: '', label: this.i18n.t('users.filter.allSchools') },
    ...this.schools().map(([code, name]) => ({ value: code, label: name, badge: code }))
  ]);
  readonly statusFilterOptions = computed<SelectOption[]>(() => [
    { value: '', label: this.i18n.t('users.filter.allStatuses') },
    { value: 'active', label: this.i18n.t('users.status.active') },
    { value: 'deactivated', label: this.i18n.t('users.status.deactivated') },
    { value: 'never', label: this.i18n.t('users.filter.never') }
  ]);

  /** What the search box shows. */
  readonly searchText = signal('');
  /** Debounced search text actually sent to the server. */
  private readonly query = signal('');
  readonly roleFilter = signal<Role | ''>('');
  readonly statusFilter = signal<UserStatusFilter>('');
  readonly schoolFilter = signal<SchoolCode | ''>('');
  private searchTimer?: ReturnType<typeof setTimeout>;
  private readonly load$ = new Subject<void>();

  readonly toast = signal('');
  /** The message on screen is a refusal, not a success. */
  readonly refused = signal(false);
  private toastTimer?: ReturnType<typeof setTimeout>;

  // ---- cards (whole population of the administrator's schools, from GET /dashboard)
  private readonly figures = signal<UserFigures | null>(null);
  readonly stats = computed(() => {
    const f = this.figures();
    return {
      total: f?.total ?? 0,
      active: f?.active ?? 0,
      jury: this.roles().reduce((sum, r) => sum + (r.client === 'MOBILE' ? (f?.byRole[r.code] ?? 0) : 0), 0),
      deactivated: f?.deactivated ?? 0,
      neverSignedIn: f?.neverSignedIn ?? 0
    };
  });
  readonly byRole = computed(() => {
    const f = this.figures();
    return this.activeRoles().map((r) => ({ role: r.code, count: f?.byRole[r.code] ?? 0 }));
  });

  readonly dialogOpen = signal(false);
  /** The edited account already is the administrator: only then is the Administrator role offered in the form. */
  private readonly editingAdmin = signal(false);
  /** Schools of the edited administrator account: it serves both and is sent back unchanged. */
  private editedAdminSchools: SchoolCode[] = [];
  /** Roles that the edited account already has: it may keep one even when it is deactivated. */
  private readonly heldRoles = signal<Role[]>([]);
  /** Schools chosen in the form: school-specific roles are offered when their school is selected. */
  private readonly formSchools = signal<SchoolCode[]>([]);
  /** Roles currently selected in the form (used for the live Web / Mobile access preview). */
  private readonly formSelectedRoles = signal<Role[]>([]);
  /** Roles offered in the form. The single administrator rule stays: roles managing users are only offered on the admin account itself. */
  readonly formRoles = computed(() => {
    const selectedSchools = this.formSchools();
    return this.roles().filter(
      (r) =>
        (r.active || this.heldRoles().includes(r.code)) &&
        (this.editingAdmin() || !managesUsers(r)) &&
        (r.school === null || selectedSchools.length === 0 || this.editingAdmin() || selectedSchools.includes(r.school as SchoolCode))
    );
  });
  /** Choices of the roles picker, with where each role works (Web or Mobile), its school scope, and what it does. */
  readonly roleOptions = computed<SelectOption[]>(() =>
    this.formRoles().map((r) => ({
      value: r.code,
      label: this.nameOf(r),
      hint: r.school ? `${r.school} · ${this.summary(r)}` : this.summary(r),
      badge: r.client === 'WEB' ? 'Web' : 'Mobile',
      badgeTone: r.client === 'WEB' ? ('blue' as const) : ('amber' as const)
    }))
  );
  /** Choices of the schools picker: the schools of the signed-in administrator (plus any already held by the admin account). */
  readonly schoolOptions = computed<SelectOption[]>(() => {
    const base = this.schools().map(([code, name]) => ({ value: code, label: name, badge: code }));
    if (!this.editingAdmin()) {
      return base;
    }
    const known = new Set(base.map((o) => o.value));
    const extras = this.editedAdminSchools
      .filter((code) => !known.has(code))
      .map((code) => ({ value: code, label: code, badge: code }));
    return [...base, ...extras];
  });
  /** Live preview of which apps the currently chosen roles open ("users.access.web" | "mobile" | "both"). */
  readonly selectedAccessKey = computed<string | null>(() => {
    const chosen = this.formSelectedRoles();
    if (chosen.length === 0) {
      return null;
    }
    const clients = new Set(chosen.map((code) => this.roles().find((r) => r.code === code)?.client ?? 'WEB'));
    return `users.access.${clients.size > 1 ? 'both' : clients.has('MOBILE') ? 'mobile' : 'web'}`;
  });
  /** True while the form shows the single Administrator account. */
  readonly editingAdminAccount = computed(() => this.editingAdmin());
  readonly editingId = signal<number | null>(null);
  /** What is wrong in each field, shown under it. */
  readonly errors = signal<Partial<Record<FormField, string>>>({});
  /** A refusal of the server that belongs to no field. */
  readonly formError = signal('');
  readonly saving = signal(false);

  readonly importOpen = signal(false);
  readonly importing = signal(false);
  readonly importError = signal('');
  readonly preview = signal<UserImportPreview | null>(null);
  readonly readyRows = computed(() => this.preview()?.rows.filter((r) => r.error === null).length ?? 0);
  readonly errorRows = computed(() => (this.preview()?.rows.length ?? 0) - this.readyRows());

  /** Delete / reset password / deactivate waiting for confirmation. */
  readonly pending = signal<PendingAction | null>(null);

  readonly form = this.fb.nonNullable.group({
    firstName: ['', Validators.required],
    lastName: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    /** One or more roles (PB-04). */
    roles: [[] as Role[]],
    /** One or more schools (PB-04). */
    schools: [[] as SchoolCode[]]
  });

  constructor() {
    // While a dialog is open, the page transition must not trap the fixed overlay (see styles.scss).
    effect(() => {
      const open = this.dialogOpen() || this.importOpen() || this.pending() !== null;
      this.document.documentElement.classList.toggle('modal-open', open);
      this.document.querySelector('app-root')?.toggleAttribute('inert', open);
    });
    inject(DestroyRef).onDestroy(() => {
      this.document.documentElement.classList.remove('modal-open');
      this.document.querySelector('app-root')?.removeAttribute('inert');
      clearTimeout(this.searchTimer);
      clearTimeout(this.toastTimer);
    });

    // Every load request cancels the previous one still in flight.
    this.load$
      .pipe(
        switchMap(() =>
          this.api
            .search({
              q: this.query(),
              role: this.roleFilter(),
              status: this.statusFilter(),
              school: this.schoolFilter(),
              page: this.pageIndex(),
              size: this.pageSize()
            })
            .pipe(
              catchError((err: unknown) => {
                this.toastError(err);
                return EMPTY;
              })
            )
        ),
        takeUntilDestroyed()
      )
      .subscribe((p) => {
        // The last row of the last page was removed: go back one page.
        if (p.users.length === 0 && p.page > 0 && p.totalPages > 0) {
          this.pageIndex.set(p.totalPages - 1);
          this.search();
          return;
        }
        this.users.set(p.users);
        this.total.set(p.totalElements);
        this.totalPages.set(Math.max(1, p.totalPages));
        this.pageIndex.set(p.page);
      });
    this.reload();

    this.roleApi.list().subscribe({ next: (roles) => this.roles.set(roles), error: (err: unknown) => this.toastError(err) });
    // correcting a field removes what was said about it
    for (const [field, control] of Object.entries<AbstractControl>(this.form.controls)) {
      control.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.errors.update((all) => ({ ...all, [field]: undefined })));
    }
    // a school-specific role does not stay selected once its school is removed
    this.form.controls.schools.valueChanges.pipe(takeUntilDestroyed()).subscribe((schools) => {
      this.formSchools.set(schools);
      if (this.editingAdmin()) {
        return;
      }
      const allowed = new Set(this.formRoles().map((r) => r.code));
      const current = this.form.controls.roles.value;
      const kept = current.filter((code) => allowed.has(code));
      if (kept.length !== current.length) {
        this.form.controls.roles.setValue(kept);
      }
    });
    this.form.controls.roles.valueChanges.pipe(takeUntilDestroyed()).subscribe((roles) => {
      this.formSelectedRoles.set(roles);
    });

    this.profileApi.me().subscribe({
      next: (me) => this.mySchools.set(me.schools as SchoolCode[]),
      error: () => this.mySchools.set(null)
    });
  }

  /** "users.access.web", "users.access.mobile" or "users.access.both" (D10). */
  accessKey(u: UserAccount): string {
    const clients = new Set(u.roles.map((code) => this.roles().find((r) => r.code === code)?.client ?? 'WEB'));
    return `users.access.${clients.size > 1 ? 'both' : clients.has('MOBILE') ? 'mobile' : 'web'}`;
  }

  /** Name of a role from its code. */
  roleLabel(code: Role): string {
    const role = this.roles().find((r) => r.code === code);
    return role ? this.nameOf(role) : code;
  }

  nameOf(role: RoleInfo): string {
    return roleName(this.i18n, role.label);
  }

  look(code: Role): { chip: string; icon: string; card: string } {
    return ROLE_LOOK[code] ?? { chip: '', icon: 'key', card: '' };
  }

  /** What the role allows today, as ticked on the Roles page. */
  permissionNames(role: RoleInfo): string {
    return role.permissions.map((p) => this.i18n.t(`perm.${p}`)).join(', ');
  }

  /** The first permissions of a role, for the dropdown. */
  private summary(role: RoleInfo): string {
    const names = role.permissions.slice(0, 2).map((p) => this.i18n.t(`perm.${p}`));
    const more = role.permissions.length - names.length;
    return names.join(', ') + (more > 0 ? ` +${more}` : '');
  }

  initials(u: UserAccount): string {
    return (u.firstName[0] ?? '') + (u.lastName[0] ?? '');
  }

  schoolCodes(u: UserAccount): string {
    return u.schools.join(' · ');
  }

  /** Configured colour token of a school for its mini badge dot in the table. */
  schoolColor(code: SchoolCode): string {
    return this.schoolContext.schools().find((s) => s.code === code)?.color ?? 'BLUE';
  }

  // ------------------------------------------------------------------ filters and paging

  onSearch(value: string): void {
    this.searchText.set(value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.query.set(value);
      this.pageIndex.set(0);
      this.search();
    }, 300);
  }

  setRole(value: string): void {
    this.roleFilter.set(value as Role | '');
    this.pageIndex.set(0);
    this.search();
  }

  setStatus(value: string): void {
    this.statusFilter.set(value as UserStatusFilter);
    this.pageIndex.set(0);
    this.search();
  }

  setSchool(value: string): void {
    this.schoolFilter.set(value as SchoolCode | '');
    this.pageIndex.set(0);
    this.search();
  }

  setPageSize(value: string): void {
    const n = Number(value);
    if (Number.isInteger(n) && n > 0) {
      this.pageSize.set(n);
      this.pageIndex.set(0);
      this.search();
    }
  }

  goTo(page: number): void {
    if (page < 0 || page >= this.totalPages()) {
      return;
    }
    this.pageIndex.set(page);
    this.search();
  }

  reviewAccounts(): void {
    clearTimeout(this.searchTimer);
    this.searchText.set('');
    this.query.set('');
    this.roleFilter.set('');
    this.schoolFilter.set('');
    this.statusFilter.set('never');
    this.pageIndex.set(0);
    this.search();
    this.table()?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  // ------------------------------------------------------------------ activation

  /** Deactivating asks for confirmation (item 20); reactivating is harmless and goes straight through. */
  toggleActive(u: UserAccount): void {
    if (u.active) {
      this.pending.set({ action: 'deactivate', user: u });
    } else {
      this.setActive(u, true);
    }
  }

  private setActive(u: UserAccount, active: boolean): void {
    this.api.setActive(u.id, active).subscribe({
      next: (updated) => {
        this.showToast(updated.active ? 'users.toast.reactivated' : 'users.toast.deactivated');
        this.reload();
      },
      error: (err: unknown) => this.toastError(err)
    });
  }

  // ------------------------------------------------------------------ create / edit

  openDialog(u?: UserAccount): void {
    this.editingId.set(u?.id ?? null);
    const admin = u?.roles.some((code) => this.roles().some((r) => r.code === code && managesUsers(r))) ?? false;
    this.editingAdmin.set(admin);
    this.heldRoles.set(u?.roles ?? []);
    this.editedAdminSchools = admin ? [...u!.schools] : [];
    const initialSchools = admin ? [...u!.schools] : this.initialSchools(u);
    const initialRoles = this.initialRoles(u);
    this.formSchools.set(initialSchools);
    this.formSelectedRoles.set(initialRoles);
    this.form.controls.roles.enable();
    this.form.controls.schools.enable();
    this.form.reset({
      firstName: u?.firstName ?? '',
      lastName: u?.lastName ?? '',
      email: u?.email ?? '',
      roles: initialRoles,
      schools: initialSchools
    });
    if (admin) {
      // the single Administrator account keeps its role and serves every school
      this.form.controls.roles.disable();
      this.form.controls.schools.disable();
    }
    this.errors.set({});
    this.formError.set('');
    this.dialogOpen.set(true);
    setTimeout(() => this.firstField()?.nativeElement.focus());
  }

  closeDialog(): void {
    this.dialogOpen.set(false);
  }

  /** Roles preselected: all roles of the edited account, none for a new one. */
  private initialRoles(u?: UserAccount): Role[] {
    if (!u) {
      return [];
    }
    const known = new Set(this.roles().map((r) => r.code));
    return u.roles.filter((code) => known.has(code));
  }

  /** Schools preselected: all schools of the edited account that the administrator manages; the sole school if the admin only has one. */
  private initialSchools(u?: UserAccount): SchoolCode[] {
    const mine = this.schools().map(([code]) => code);
    if (u) {
      return u.schools.filter((code) => mine.includes(code));
    }
    return mine.length === 1 ? [mine[0]] : [];
  }

  save(): void {
    const v = this.form.getRawValue();
    const missing: Partial<Record<FormField, string>> = {
      ...(!v.firstName.trim() && { firstName: this.i18n.t('users.form.errFirstName') }),
      ...(!v.lastName.trim() && { lastName: this.i18n.t('users.form.errLastName') }),
      ...((!v.email.trim() || this.form.controls.email.invalid) && { email: this.i18n.t('users.form.errEmail') }),
      ...(v.roles.length === 0 && { roles: this.i18n.t('users.form.errRole') }),
      ...(v.schools.length === 0 && { schools: this.i18n.t('users.form.errSchool') })
    };
    this.errors.set(missing);
    this.formError.set('');
    if (v.roles.length === 0 || v.schools.length === 0 || Object.keys(missing).length > 0) {
      return;
    }
    const draft: UserAccountDraft = {
      firstName: v.firstName.trim(),
      lastName: v.lastName.trim(),
      email: v.email.trim().toLowerCase(),
      roles: [...v.roles],
      schools: this.editingAdmin() ? [...this.editedAdminSchools] : [...v.schools]
    };
    const id = this.editingId();
    this.saving.set(true);
    const call: Observable<CreatedAccount> =
      id === null ? this.api.create(draft) : this.api.update(id, draft).pipe(map((user) => ({ user, emailSent: true })));
    call.subscribe({
      next: ({ user, emailSent }) => {
        this.saving.set(false);
        this.reload();
        this.closeDialog();
        this.showToast(id === null ? (emailSent ? 'users.toast.createdMailed' : 'users.toast.createdNotMailed') : 'users.toast.saved', { email: user.email });
      },
      error: (err: unknown) => {
        this.saving.set(false);
        const status = err instanceof HttpErrorResponse ? err.status : 0;
        if (status === 409) {
          this.errors.set({ email: this.i18n.t('users.form.errTaken', { email: draft.email }) });
          return;
        }
        const message = serverMessage(err);
        if (message && (status === 400 || status === 422)) {
          this.formError.set(message);
          return;
        }
        this.formError.set(this.i18n.t('users.form.errSave'));
      }
    });
  }

  // ------------------------------------------------------------------ deactivate, temporary password, delete

  askReset(u: UserAccount): void {
    this.pending.set({ action: 'reset', user: u });
  }

  askDelete(u: UserAccount): void {
    this.pending.set({ action: 'delete', user: u });
  }

  /** The Administrator confirmed the pending deactivation, reset or delete. */
  confirmPending(): void {
    const p = this.pending();
    if (!p) {
      return;
    }
    this.pending.set(null);
    if (p.action === 'deactivate') {
      this.setActive(p.user, false);
      return;
    }
    if (p.action === 'reset') {
      this.api.resetPassword(p.user.id).subscribe({
        next: ({ emailSent }) => {
          this.users.update((list) => list.map((x) => (x.id === p.user.id ? { ...x, mustChangePassword: true } : x)));
          this.showToast(emailSent ? 'users.toast.resetMailed' : 'users.toast.resetNotMailed', { email: p.user.email });
        },
        error: (err: unknown) => this.toastError(err)
      });
      return;
    }
    this.api.remove(p.user.id).subscribe({
      next: () => {
        this.reload();
        this.showToast('users.toast.deleted', { email: p.user.email });
      },
      error: (err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 409) {
          this.showText(this.i18n.t('users.toast.deleteBlocked'), true);
        } else {
          this.toastError(err);
        }
      }
    });
  }

  // ------------------------------------------------------------------ import

  openImport(): void {
    this.preview.set(null);
    this.importing.set(false);
    this.importError.set('');
    this.importOpen.set(true);
  }

  closeImport(): void {
    this.importOpen.set(false);
  }

  /** Sends the chosen file (.xlsx, .xls or .csv) to the backend, which checks every row and returns a preview. */
  onFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    this.preview.set(null);
    this.importError.set('');
    this.importing.set(true);
    this.api.previewImport(file).subscribe({
      next: (p) => {
        this.importing.set(false);
        this.preview.set(p);
      },
      error: (err: unknown) => {
        this.importing.set(false);
        this.importError.set(serverMessage(err) || this.i18n.t('users.import.errRead'));
      }
    });
  }

  confirmImport(): void {
    const p = this.preview();
    if (!p || this.readyRows() === 0) {
      return;
    }
    this.saving.set(true);
    this.api.confirmImport(p).subscribe({
      next: (result) => {
        this.saving.set(false);
        this.closeImport();
        this.reload();
        const notMailed = result.accounts.filter((a) => !a.emailSent);
        this.showToast(notMailed.length > 0 ? 'users.toast.importedNotMailed' : 'users.toast.imported', {
          count: result.createdCount,
          failed: notMailed.length
        });
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.importError.set(serverMessage(err) || this.i18n.t('users.import.errRead'));
      }
    });
  }

  // ------------------------------------------------------------------ helpers

  /** Reloads the current page with the current filters. */
  private search(): void {
    this.load$.next();
  }

  /** Page and cards: after any change to the accounts. */
  private reload(): void {
    this.search();
    this.api.figures().subscribe({
      next: (f) => this.figures.set(f),
      error: () => this.figures.set(null)
    });
  }

  /** The backend explains refusals such as "last active administrator" or "cannot deactivate yourself". */
  private toastError(err: unknown): void {
    const message = serverMessage(err);
    if (message && err instanceof HttpErrorResponse && (err.status === 400 || err.status === 422)) {
      this.showText(message, true);
    } else {
      this.showText(this.i18n.t('users.toast.failed'), true);
    }
  }

  private showToast(key: string, params?: TranslateParams): void {
    this.showText(this.i18n.t(key, params));
  }

  private showText(text: string, refused = false): void {
    this.toast.set(text);
    this.refused.set(refused);
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(''), refused ? 8000 : 4200);
  }
}

/** The administrator is whoever may manage the accounts, whatever the name of the role. */
function managesUsers(role: RoleInfo): boolean {
  return role.permissions.includes('MANAGE_USERS');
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
