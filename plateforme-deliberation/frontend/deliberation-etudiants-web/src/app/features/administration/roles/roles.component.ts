import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { ProfileApi } from '../../../core/api/profile.api';
import { RoleApi } from '../../../core/api/role.api';
import { I18nService, TranslateParams } from '../../../core/i18n/i18n.service';
import { RoleNamePipe, roleName } from '../../../core/i18n/role-name.pipe';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { Permission } from '../../../core/models/permission.model';
import { PermissionGroup, RoleInfo } from '../../../core/models/role-info.model';
import { SCHOOLS } from '../../../core/models/school.model';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';
import { SelectComponent, SelectOption } from '../../../shared/components/select/select.component';
import { PortalDirective } from '../../../shared/directives/portal.directive';

/** Value of the school list for a role that every school shares. */
const EVERY_SCHOOL = 'ALL';

/**
 * Roles and their permissions (PB-63): create, rename, deactivate or delete a role, and tick what it allows.
 * The server applies a change at the holder's next request; the menus follow at the next sign-in.
 */
@Component({
  selector: 'app-roles',
  imports: [FormsModule, RouterLink, IconComponent, PageHeaderComponent, SelectComponent, PortalDirective, TranslatePipe, RoleNamePipe],
  templateUrl: './roles.component.html',
  // the table, the dialogs and the row buttons are those of the Users page
  styleUrls: ['../users/users.component.scss', './roles.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closeDialog(); pending.set(null)' }
})
export class RolesComponent {
  private readonly api = inject(RoleApi);
  private readonly document = inject(DOCUMENT);
  readonly i18n = inject(I18nService);
  private readonly nameField = viewChild<ElementRef<HTMLInputElement>>('nameField');

  readonly roles = signal<RoleInfo[] | null>(null);
  readonly loadFailed = signal(false);
  readonly groups = signal<PermissionGroup[]>([]);
  private readonly mySchools = signal<string[]>([]);

  // ---- form
  readonly dialogOpen = signal(false);
  /** The role being changed or read, null for a new one. */
  readonly editing = signal<RoleInfo | null>(null);
  readonly readOnly = computed(() => this.editing()?.editable === false);
  readonly name = signal('');
  readonly school = signal<string>('');
  readonly ticked = signal<ReadonlySet<Permission>>(new Set());
  readonly formError = signal('');
  readonly saving = signal(false);

  /** A role can be shared only by who may change the shared ones. */
  readonly schoolOptions = computed<SelectOption[]>(() => {
    const own = this.mySchools().map((code) => ({ value: code, label: schoolName(code), badge: code }));
    const canShare = (this.roles() ?? []).some((role) => role.school === null && role.editable);
    return canShare ? [{ value: EVERY_SCHOOL, label: this.i18n.t('roles.shared') }, ...own] : own;
  });

  /** Deactivation or deletion waiting for the confirmation. */
  readonly pending = signal<{ action: 'deactivate' | 'delete'; role: RoleInfo } | null>(null);

  readonly toast = signal<{ text: string; refused: boolean } | null>(null);
  private toastTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    effect(() => this.document.documentElement.classList.toggle('modal-open', this.dialogOpen() || this.pending() !== null));
    inject(DestroyRef).onDestroy(() => {
      this.document.documentElement.classList.remove('modal-open');
      clearTimeout(this.toastTimer);
    });
    this.reload();
    this.api.permissions().subscribe({ next: (groups) => this.groups.set(groups), error: () => this.loadFailed.set(true) });
    inject(ProfileApi).me().subscribe({ next: (me) => this.mySchools.set(me.schools), error: () => this.mySchools.set([]) });
  }

  private reload(): void {
    this.api.list().subscribe({
      next: (roles) => {
        this.loadFailed.set(false);
        this.roles.set(roles);
      },
      error: () => this.loadFailed.set(true)
    });
  }

  schoolLabel(role: RoleInfo): string {
    return role.school === null ? this.i18n.t('roles.shared') : schoolName(role.school);
  }

  permissionNames(role: RoleInfo): string {
    const inFormOrder = this.groups().flatMap((group) => group.permissions);
    return inFormOrder.filter((permission) => role.permissions.includes(permission)).map((permission) => this.i18n.t(`perm.${permission}`)).join(', ');
  }

  // ------------------------------------------------------------------ form

  openDialog(role?: RoleInfo): void {
    this.editing.set(role ?? null);
    this.name.set(role ? roleName(this.i18n, role.label) : '');
    const options = this.schoolOptions();
    this.school.set(role ? (role.school ?? EVERY_SCHOOL) : options.length === 1 ? options[0].value : '');
    this.ticked.set(new Set(role?.permissions ?? []));
    this.formError.set('');
    this.dialogOpen.set(true);
    setTimeout(() => this.nameField()?.nativeElement.focus());
  }

  closeDialog(): void {
    this.dialogOpen.set(false);
  }

  toggle(permission: Permission): void {
    this.ticked.update((held) => {
      const next = new Set(held);
      if (!next.delete(permission)) {
        next.add(permission);
      }
      return next;
    });
  }

  save(): void {
    if (this.saving() || this.readOnly()) {
      return;
    }
    const typed = this.name().trim();
    const role = this.editing();
    // a default role shows its translated name: unchanged, it keeps the stored one
    const label = role && typed === roleName(this.i18n, role.label) ? role.label : typed;
    if (!label) {
      return this.fail('roles.err.name');
    }
    if (!role && !this.school()) {
      return this.fail('roles.err.school');
    }
    if (this.ticked().size === 0) {
      return this.fail('roles.err.permission');
    }
    const draft = { label, permissions: [...this.ticked()] };
    const call = role ? this.api.update(role.id, draft) : this.api.create(draft, this.school() === EVERY_SCHOOL ? null : this.school());
    this.saving.set(true);
    call.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.closeDialog();
        this.reload();
        this.show(role ? 'roles.toast.saved' : 'roles.toast.created', { name: roleName(this.i18n, saved.label) });
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.fail(statusOf(err) === 409 ? 'roles.err.taken' : errorKey(err));
      }
    });
  }

  private fail(key: string): void {
    this.formError.set(this.i18n.t(key));
  }

  // ------------------------------------------------------------------ activation and deletion

  /** Deactivating takes the permissions away from people: it asks first. */
  toggleActive(role: RoleInfo): void {
    if (role.active) {
      this.pending.set({ action: 'deactivate', role });
    } else {
      this.setActive(role, true);
    }
  }

  confirmPending(): void {
    const p = this.pending();
    this.pending.set(null);
    if (p?.action === 'deactivate') {
      this.setActive(p.role, false);
    } else if (p) {
      this.api.remove(p.role.id).subscribe({
        next: () => {
          this.reload();
          this.show('roles.toast.deleted', { name: roleName(this.i18n, p.role.label) });
        },
        error: (err: unknown) => {
          this.reload();
          this.refuse(statusOf(err) === 409 ? 'roles.err.inUse' : errorKey(err));
        }
      });
    }
  }

  private setActive(role: RoleInfo, active: boolean): void {
    this.api.setActive(role.id, active).subscribe({
      next: () => {
        this.reload();
        this.show(active ? 'roles.toast.activated' : 'roles.toast.deactivated', { name: roleName(this.i18n, role.label) });
      },
      error: (err: unknown) => this.refuse(errorKey(err))
    });
  }

  private refuse(key: string): void {
    this.show(key, undefined, true);
  }

  private show(key: string, params?: TranslateParams, refused = false): void {
    this.toast.set({ text: this.i18n.t(key, params), refused });
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(null), 5000);
  }
}

function schoolName(code: string): string {
  return (SCHOOLS as Record<string, string>)[code] ?? code;
}

function statusOf(err: unknown): number {
  return err instanceof HttpErrorResponse ? err.status : 0;
}

/** 422: the server refuses to leave the platform without anyone who can manage the roles. */
function errorKey(err: unknown): string {
  return statusOf(err) === 422 ? 'roles.err.lastManager' : 'roles.err.failed';
}
