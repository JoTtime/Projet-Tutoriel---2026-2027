import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';

import { ProfileApi } from '../../../core/api/profile.api';
import { RoleApi } from '../../../core/api/role.api';
import { fold } from '../../../core/i18n/fold';
import { I18nService } from '../../../core/i18n/i18n.service';
import { RoleNamePipe, roleName } from '../../../core/i18n/role-name.pipe';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { Permission } from '../../../core/models/permission.model';
import { PermissionGroup, RoleInfo } from '../../../core/models/role-info.model';
import { SchoolContextService } from '../../../core/services/school-context.service';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';
import { SelectComponent, SelectOption } from '../../../shared/components/select/select.component';
import { PortalDirective } from '../../../shared/directives/portal.directive';

/** What one role allows in one area. */
interface AreaOfRole {
  area: string;
  held: Permission[];
  total: number;
}

/** Permissions written out in a row of the list; the others are counted. */
const SHOWN = 3;

/**
 * Roles and their permissions (PB-63): see, create, rename, deactivate or delete a role, and tick what it allows.
 * A new role has no school field: the server takes the school from the account. The server applies a change at the
 * holder's next request; the menus follow at the next sign-in.
 */
@Component({
  selector: 'app-roles',
  imports: [FormsModule, RouterLink, IconComponent, PageHeaderComponent, SelectComponent, PortalDirective, TranslatePipe, RoleNamePipe],
  templateUrl: './roles.component.html',
  // the table, the small dialogs and the row buttons are those of the Users page
  styleUrls: ['../users/users.component.scss', './roles.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'onEscape()' }
})
export class RolesComponent {
  private readonly api = inject(RoleApi);
  private readonly schoolContext = inject(SchoolContextService);
  private readonly document = inject(DOCUMENT);
  readonly i18n = inject(I18nService);
  private readonly nameField = viewChild<ElementRef<HTMLInputElement>>('nameField');
  private readonly panelTitle = viewChild<ElementRef<HTMLElement>>('panelTitle');

  readonly roles = signal<RoleInfo[] | null>(null);
  readonly loadFailed = signal(false);
  readonly groups = signal<PermissionGroup[]>([]);
  private readonly mySchools = signal<string[]>([]);

  // ---- list
  readonly search = signal('');
  readonly pageIndex = signal(0);
  readonly pageSize = signal(10);
  readonly pageSizeOptions: SelectOption[] = [
    { value: '10', label: '10' },
    { value: '25', label: '25' },
    { value: '50', label: '50' },
    { value: '100', label: '100' }
  ];
  /** The roles whose name, or what they can do, contains what is typed. */
  readonly rows = computed(() => {
    const wanted = fold(this.search());
    return (this.roles() ?? [])
      .map((role) => {
        const allowed = this.areasOf(role).flatMap((area) => area.held);
        const named = fold(roleName(this.i18n, role.label)).includes(wanted);
        const matching = named ? allowed : allowed.filter((p) => fold(this.permissionName(p)).includes(wanted));
        // what was searched for comes first
        const first = [...matching, ...allowed.filter((p) => !matching.includes(p))].slice(0, SHOWN);
        return { role, can: this.sentence(first), more: allowed.length - first.length, found: named || matching.length > 0 };
      })
      .filter((row) => row.found);
  });
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.rows().length / this.pageSize())));
  readonly safePage = computed(() => Math.min(this.pageIndex(), this.totalPages() - 1));
  readonly pagedRows = computed(() => {
    const start = this.safePage() * this.pageSize();
    return this.rows().slice(start, start + this.pageSize());
  });
  readonly rangeFrom = computed(() => (this.rows().length === 0 ? 0 : this.safePage() * this.pageSize() + 1));
  readonly rangeTo = computed(() => Math.min(this.rows().length, (this.safePage() + 1) * this.pageSize()));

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

  // ---- side panel: read a role, or the form
  readonly panel = signal<'view' | 'form' | null>(null);
  /** The role being read or changed, null for a new one. */
  readonly current = signal<RoleInfo | null>(null);
  readonly areas = computed(() => {
    const role = this.current();
    return role ? this.areasOf(role) : [];
  });
  readonly name = signal('');
  readonly ticked = signal<ReadonlySet<Permission>>(new Set());
  readonly nameError = signal('');
  readonly permissionError = signal('');
  /** The change did not go through, for a reason that belongs to no field. */
  readonly saveError = signal('');
  readonly saving = signal(false);
  /** The person wants to leave a form that has changes. */
  readonly leaving = signal(false);
  private readonly openAreas = signal<ReadonlySet<string>>(new Set());

  /** The areas of the platform, each with what it contains: one opens only those the role needs. */
  readonly choices = computed(() => {
    const held = this.current()?.permissions ?? [];
    return this.groups()
      .map((group) => {
        const offered = group.permissions.filter((p) => group.grantable.includes(p) || held.includes(p));
        const chosen = offered.filter((p) => this.ticked().has(p));
        return { area: group.area, offered, contains: this.sentence(offered), chosen: chosen.length, open: this.openAreas().has(group.area) };
      })
      .filter((choice) => choice.offered.length > 0);
  });
  private readonly changed = computed(() => {
    const role = this.current();
    const before = role?.permissions ?? [];
    return (
      this.name().trim() !== (role ? roleName(this.i18n, role.label) : '') ||
      this.ticked().size !== before.length ||
      before.some((p) => !this.ticked().has(p))
    );
  });
  /** Whoever may change the shared roles creates default roles; anyone else creates them for his or her school. */
  readonly ownerNote = computed(() =>
    (this.roles() ?? []).some((role) => role.school === null && role.editable)
      ? this.i18n.t('roles.owner.default')
      : this.i18n.t('roles.owner.school', { school: this.mySchools().map((code) => this.schoolContext.schoolName(code)).join(', ') })
  );

  // ---- deactivation or deletion, waiting for the confirmation
  readonly pending = signal<{ action: 'deactivate' | 'delete'; role: RoleInfo } | null>(null);
  /** Why it cannot be done: takes the place of the question. */
  readonly refusal = signal<{ title: string; text: string } | null>(null);

  readonly toast = signal('');
  private toastTimer?: ReturnType<typeof setTimeout>;
  /** Where the keyboard was before a panel or a dialog opened. */
  private opener: HTMLElement | null = null;
  /** Where it was in the form when the person was asked about unsaved changes. */
  private typing: HTMLElement | null = null;

  constructor() {
    effect(() => this.lockPage(this.panel() !== null || this.pending() !== null));
    inject(DestroyRef).onDestroy(() => {
      this.lockPage(false);
      clearTimeout(this.toastTimer);
    });
    this.reload();
    this.api.permissions().subscribe({ next: (groups) => this.groups.set(groups), error: () => this.loadFailed.set(true) });
    inject(ProfileApi).me().subscribe({ next: (me) => this.mySchools.set(me.schools), error: () => this.mySchools.set([]) });
  }

  /** Behind a panel the page neither moves nor takes the keyboard. */
  private lockPage(locked: boolean): void {
    this.document.documentElement.classList.toggle('modal-open', locked);
    this.document.querySelector('app-root')?.toggleAttribute('inert', locked);
  }

  reload(): void {
    this.api.list().subscribe({
      next: (roles) => {
        this.loadFailed.set(false);
        this.roles.set(roles);
      },
      error: () => this.loadFailed.set(true)
    });
  }

  private areasOf(role: RoleInfo): AreaOfRole[] {
    return this.groups().map(({ area, permissions }) => ({
      area,
      held: permissions.filter((p) => role.permissions.includes(p)),
      total: permissions.length
    }));
  }

  permissionName(permission: Permission): string {
    return this.i18n.t(`perm.${permission}`);
  }

  /** "Import marks, correct a mark, enter resit marks" */
  private sentence(permissions: Permission[]): string {
    return permissions.map((p, i) => (i === 0 ? this.permissionName(p) : lowerFirst(this.permissionName(p)))).join(', ');
  }

  schoolOf(role: RoleInfo): string {
    return this.schoolContext.schoolName(role.school ?? '');
  }

  // ------------------------------------------------------------------ side panel

  view(role: RoleInfo): void {
    this.show('view', role);
    setTimeout(() => this.panelTitle()?.nativeElement.focus());
  }

  edit(role: RoleInfo | null): void {
    this.name.set(role ? roleName(this.i18n, role.label) : '');
    this.ticked.set(new Set(role?.permissions ?? []));
    this.nameError.set('');
    this.permissionError.set('');
    this.saveError.set('');
    // what the role already allows is in sight
    this.openAreas.set(new Set(role ? this.areasOf(role).filter((a) => a.held.length > 0).map((a) => a.area) : []));
    this.leaving.set(false);
    this.show('form', role);
    setTimeout(() => this.nameField()?.nativeElement.focus());
  }

  private show(panel: 'view' | 'form', role: RoleInfo | null): void {
    if (this.panel() === null) {
      this.rememberFocus();
    }
    this.current.set(role);
    this.panel.set(panel);
  }

  /** Closes, but never throws away what was typed without asking. */
  close(): void {
    if (this.saving()) {
      return;
    }
    if (this.panel() === 'form' && this.changed() && !this.leaving()) {
      this.typing = this.document.activeElement as HTMLElement | null;
      this.leaving.set(true);
      return;
    }
    this.leave();
  }

  /** Back to the form, where the keyboard was. */
  stay(): void {
    this.leaving.set(false);
    setTimeout(() => (this.typing?.isConnected ? this.typing : this.nameField()?.nativeElement)?.focus());
  }

  leave(): void {
    this.panel.set(null);
    this.leaving.set(false);
    this.restoreFocus();
  }

  onEscape(): void {
    if (this.pending()) {
      this.cancelPending();
    } else if (this.panel()) {
      this.close();
    }
  }

  // ------------------------------------------------------------------ form

  toggleArea(area: string): void {
    this.openAreas.update((open) => toggled(open, area));
  }

  toggle(permission: Permission): void {
    this.ticked.update((held) => toggled(held, permission));
    this.permissionError.set('');
    this.saveError.set('');
  }

  /** Ticks everything in the area, or nothing when everything is ticked already. */
  toggleAll(permissions: Permission[]): void {
    const all = permissions.every((p) => this.ticked().has(p));
    this.ticked.update((held) => new Set(all ? [...held].filter((p) => !permissions.includes(p)) : [...held, ...permissions]));
    this.permissionError.set('');
    this.saveError.set('');
  }

  /** On leaving the field: says at once that the name is missing or taken, without waiting for the server. */
  checkName(): boolean {
    const typed = fold(this.name());
    const taken = (this.roles() ?? []).some(
      (role) => role.id !== this.current()?.id && (fold(role.label) === typed || fold(roleName(this.i18n, role.label)) === typed)
    );
    this.nameError.set(!typed ? this.i18n.t('roles.err.name') : taken ? this.i18n.t('roles.err.taken') : '');
    return this.nameError() === '';
  }

  save(): void {
    if (this.saving()) {
      return;
    }
    this.saveError.set('');
    const named = this.checkName();
    this.permissionError.set(this.ticked().size === 0 ? this.i18n.t('roles.err.permission') : '');
    if (!named || this.permissionError()) {
      if (!named) {
        this.nameField()?.nativeElement.focus();
      }
      return;
    }
    const role = this.current();
    if (role && !this.changed()) {
      return this.leave();
    }
    const typed = this.name().trim();
    // a default role shows its translated name: unchanged, it keeps the stored one
    const label = role && typed === roleName(this.i18n, role.label) ? role.label : typed;
    const draft = { label, permissions: [...this.ticked()] };
    this.saving.set(true);
    (role ? this.api.update(role.id, draft) : this.api.create(draft)).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.leave();
        this.reload();
        this.say(role ? 'roles.toast.saved' : 'roles.toast.created', saved);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        if (statusOf(err) === 409) {
          this.nameError.set(this.i18n.t('roles.err.taken'));
          this.nameField()?.nativeElement.focus();
        } else if (statusOf(err) === 422 && role?.permissions.includes('MANAGE_ROLES') && !this.ticked().has('MANAGE_ROLES')) {
          this.permissionError.set(this.i18n.t('roles.err.lastManager'));
        } else {
          this.saveError.set(this.i18n.t(errorKey(err)));
          if (statusOf(err) === 404) {
            this.reload();
          }
        }
      }
    });
  }

  // ------------------------------------------------------------------ activation and deletion

  /** Deactivating takes the permissions away from people: it asks first. */
  toggleActive(role: RoleInfo): void {
    if (role.active) {
      this.ask('deactivate', role);
    } else {
      this.api.setActive(role.id, true).subscribe({
        next: () => {
          this.reload();
          this.say('roles.toast.activated', role);
        },
        error: (err: unknown) => {
          this.ask('deactivate', role);
          this.refuse('other', role, this.i18n.t(errorKey(err)));
        }
      });
    }
  }

  ask(action: 'deactivate' | 'delete', role: RoleInfo): void {
    this.rememberFocus();
    this.refusal.set(null);
    if (action === 'delete' && role.users > 0) {
      this.refuse('delete', role, this.i18n.plural('roles.err.inUse', role.users));
    }
    this.pending.set({ action, role });
  }

  cancelPending(): void {
    if (!this.saving()) {
      this.pending.set(null);
      this.restoreFocus();
    }
  }

  confirmPending(): void {
    const p = this.pending();
    if (!p || this.saving()) {
      return;
    }
    this.saving.set(true);
    const call: Observable<unknown> = p.action === 'delete' ? this.api.remove(p.role.id) : this.api.setActive(p.role.id, false);
    call.subscribe({
      next: () => {
        this.saving.set(false);
        this.cancelPending();
        this.reload();
        this.say(p.action === 'delete' ? 'roles.toast.deleted' : 'roles.toast.deactivated', p.role);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.reload();
        if (statusOf(err) === 409) {
          this.refuse('delete', p.role, this.i18n.plural('roles.err.inUse', Math.max(1, p.role.users)));
        } else if (statusOf(err) === 422 && p.role.permissions.includes('MANAGE_ROLES')) {
          this.refuse('lastManager', p.role, this.i18n.t('roles.err.lastManagerRole'));
        } else {
          this.refuse('other', p.role, this.i18n.t(errorKey(err)));
        }
      }
    });
  }

  private refuse(title: 'delete' | 'lastManager' | 'other', role: RoleInfo, text: string): void {
    this.refusal.set({ title: this.i18n.t(`roles.refused.${title}`, { name: roleName(this.i18n, role.label) }), text });
  }

  // ------------------------------------------------------------------ helpers

  private rememberFocus(): void {
    this.opener = this.document.activeElement as HTMLElement | null;
  }

  private restoreFocus(): void {
    const opener = this.opener;
    setTimeout(() => opener?.isConnected && opener.focus());
  }

  private say(key: string, role: RoleInfo): void {
    this.toast.set(this.i18n.t(key, { name: roleName(this.i18n, role.label) }));
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(''), 5000);
  }
}

function toggled<T>(set: ReadonlySet<T>, value: T): Set<T> {
  const next = new Set(set);
  if (!next.delete(value)) {
    next.add(value);
  }
  return next;
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

function statusOf(err: unknown): number {
  return err instanceof HttpErrorResponse ? err.status : 0;
}

/** What to tell the person, for a refusal that no field explains. */
function errorKey(err: unknown): string {
  switch (statusOf(err)) {
    case 403:
      return 'roles.err.forbidden';
    case 404:
      return 'roles.err.gone';
    case 422:
      return 'roles.err.refused';
    default:
      return 'roles.err.failed';
  }
}
