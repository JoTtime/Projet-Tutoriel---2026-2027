import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { UserAdminApi } from '../../../core/api/user-admin.api';
import { I18nService, TranslateParams } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { ROLE_KEYS, ROLES, Role, accessOf } from '../../../core/models/role.model';
import { SCHOOLS, SchoolCode } from '../../../core/models/school.model';
import { UserAccount, UserAccountDraft, UserImportPreview } from '../../../core/models/user-account.model';
import { IconComponent } from '../../../shared/components/icon/icon.component';

type StatusFilter = '' | 'active' | 'deactivated' | 'never';

/** Colour class of a role chip, as in the mock-up. */
const ROLE_CHIP: Record<Role, string> = {
  ADMIN: 'n',
  GESTIONNAIRE: 'b',
  JURY: 'b',
  PRESIDENT: 'a',
  AUDITEUR: ''
};

/** Template of the Excel import (UC-03): first name, last name, e-mail, roles, schools. */
export const IMPORT_TEMPLATE_URL = 'assets/templates/users-import-template.xlsx';

/**
 * Users and roles (mock-up "Delibero_Users_and_roles", UC-03).
 * A person can hold several roles. People sign in with their e-mail; a new account gets a temporary password by e-mail.
 */
@Component({
  selector: 'app-users',
  imports: [ReactiveFormsModule, RouterLink, IconComponent, TranslatePipe],
  templateUrl: './users.component.html',
  styleUrl: './users.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closeDialog(); closeImport()' }
})
export class UsersComponent {
  private readonly api = inject(UserAdminApi);
  private readonly fb = inject(FormBuilder);
  readonly i18n = inject(I18nService);
  private readonly table = viewChild<ElementRef<HTMLElement>>('table');
  private readonly firstField = viewChild<ElementRef<HTMLInputElement>>('firstField');

  readonly roles = ROLES;
  readonly roleKeys = ROLE_KEYS;
  readonly roleChip = ROLE_CHIP;
  readonly schools = Object.entries(SCHOOLS) as [SchoolCode, string][];
  readonly templateUrl = IMPORT_TEMPLATE_URL;

  readonly users = signal<UserAccount[]>([]);
  readonly query = signal('');
  readonly roleFilter = signal<Role | ''>('');
  readonly statusFilter = signal<StatusFilter>('');
  readonly toast = signal('');
  private toastTimer?: ReturnType<typeof setTimeout>;

  readonly dialogOpen = signal(false);
  readonly editingId = signal<number | null>(null);
  readonly formError = signal('');
  readonly saving = signal(false);

  readonly importOpen = signal(false);
  readonly importing = signal(false);
  readonly preview = signal<UserImportPreview | null>(null);
  readonly readyRows = computed(() => this.preview()?.rows.filter((r) => r.error === null).length ?? 0);
  readonly errorRows = computed(() => (this.preview()?.rows.length ?? 0) - this.readyRows());

  readonly form = this.fb.nonNullable.group({
    firstName: ['', Validators.required],
    lastName: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    roles: [[] as Role[]],
    schools: [['SJI'] as SchoolCode[]]
  });

  readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    const role = this.roleFilter();
    const status = this.statusFilter();
    return this.users().filter((u) => {
      if (role && !u.roles.includes(role)) {
        return false;
      }
      if (status === 'active' && !u.active) {
        return false;
      }
      if (status === 'deactivated' && u.active) {
        return false;
      }
      if (status === 'never' && !(u.active && !u.lastSignInAt)) {
        return false;
      }
      return !q || `${u.firstName} ${u.lastName} ${u.email}`.toLowerCase().includes(q);
    });
  });

  readonly stats = computed(() => {
    const list = this.users();
    return {
      total: list.length,
      active: list.filter((u) => u.active).length,
      jury: list.filter((u) => u.roles.includes('JURY') || u.roles.includes('PRESIDENT')).length,
      deactivated: list.filter((u) => !u.active).length,
      neverSignedIn: list.filter((u) => u.active && !u.lastSignInAt).length
    };
  });

  readonly byRole = computed(() => {
    const list = this.users();
    const counts = ROLES.map((r) => ({ role: r, count: list.filter((u) => u.roles.includes(r)).length }));
    const max = Math.max(1, ...counts.map((c) => c.count));
    return counts.map((c) => ({ ...c, width: (c.count / max) * 100 }));
  });

  constructor() {
    this.reload();
  }

  /** "users.access.web", "users.access.mobile" or "users.access.both" (D10). */
  accessKey(u: UserAccount): string {
    return `users.access.${accessOf(u.roles)}`;
  }

  initials(u: UserAccount): string {
    return (u.firstName[0] ?? '') + (u.lastName[0] ?? '');
  }

  schoolCodes(u: UserAccount): string {
    return u.schools.join(' · ');
  }

  reviewAccounts(): void {
    this.query.set('');
    this.roleFilter.set('');
    this.statusFilter.set('never');
    this.table()?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  toggleActive(u: UserAccount): void {
    this.api.setActive(u.id, !u.active).subscribe((updated) => {
      this.users.update((list) => list.map((x) => (x.id === updated.id ? updated : x)));
      this.showToast(updated.active ? 'users.toast.reactivated' : 'users.toast.deactivated');
    });
  }

  openDialog(u?: UserAccount): void {
    this.editingId.set(u?.id ?? null);
    this.form.reset({
      firstName: u?.firstName ?? '',
      lastName: u?.lastName ?? '',
      email: u?.email ?? '',
      roles: u ? [...u.roles] : ['GESTIONNAIRE'],
      schools: u ? [...u.schools] : ['SJI']
    });
    this.formError.set('');
    this.dialogOpen.set(true);
    setTimeout(() => this.firstField()?.nativeElement.focus());
  }

  closeDialog(): void {
    this.dialogOpen.set(false);
  }

  hasRole(role: Role): boolean {
    return this.form.controls.roles.value.includes(role);
  }

  hasSchool(code: SchoolCode): boolean {
    return this.form.controls.schools.value.includes(code);
  }

  toggleRole(role: Role): void {
    const current = this.form.controls.roles.value;
    this.form.controls.roles.setValue(current.includes(role) ? current.filter((r) => r !== role) : [...current, role]);
  }

  toggleSchool(code: SchoolCode): void {
    const current = this.form.controls.schools.value;
    this.form.controls.schools.setValue(current.includes(code) ? current.filter((s) => s !== code) : [...current, code]);
  }

  save(): void {
    const v = this.form.getRawValue();
    if (!v.firstName.trim() || !v.lastName.trim() || !v.email.trim()) {
      return this.fail('users.form.errRequired');
    }
    if (this.form.controls.email.invalid) {
      return this.fail('users.form.errEmail');
    }
    if (v.roles.length === 0) {
      return this.fail('users.form.errRole');
    }
    if (v.schools.length === 0) {
      return this.fail('users.form.errSchool');
    }
    const draft: UserAccountDraft = {
      firstName: v.firstName.trim(),
      lastName: v.lastName.trim(),
      email: v.email.trim().toLowerCase(),
      roles: ROLES.filter((r) => v.roles.includes(r)),
      schools: v.schools
    };
    const id = this.editingId();
    this.saving.set(true);
    const call = id === null ? this.api.create(draft) : this.api.update(id, draft);
    call.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.users.update((list) => (id === null ? [saved, ...list] : list.map((x) => (x.id === saved.id ? saved : x))));
        this.closeDialog();
        this.showToast(id === null ? 'users.toast.created' : 'users.toast.saved', { email: saved.email });
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.fail(
          err instanceof HttpErrorResponse && err.status === 409 ? 'users.form.errTaken' : 'users.form.errSave',
          { email: draft.email }
        );
      }
    });
  }

  openImport(): void {
    this.preview.set(null);
    this.importing.set(false);
    this.importOpen.set(true);
  }

  closeImport(): void {
    this.importOpen.set(false);
  }

  /** Sends the chosen .xlsx file to the backend, which checks every row and returns a preview. */
  onFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    this.preview.set(null);
    this.importing.set(true);
    this.api.previewImport(file).subscribe({
      next: (p) => {
        this.importing.set(false);
        this.preview.set(p);
      },
      error: () => this.importing.set(false)
    });
  }

  confirmImport(): void {
    const p = this.preview();
    if (!p || this.readyRows() === 0) {
      return;
    }
    this.saving.set(true);
    this.api.confirmImport(p).subscribe((count) => {
      this.saving.set(false);
      this.closeImport();
      this.reload();
      this.showToast('users.toast.imported', { count });
    });
  }

  private fail(key: string, params?: TranslateParams): void {
    this.formError.set(this.i18n.t(key, params));
  }

  private reload(): void {
    this.api.list().subscribe((list) => this.users.set(list));
  }

  private showToast(key: string, params?: TranslateParams): void {
    this.toast.set(this.i18n.t(key, params));
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(''), 3200);
  }
}
