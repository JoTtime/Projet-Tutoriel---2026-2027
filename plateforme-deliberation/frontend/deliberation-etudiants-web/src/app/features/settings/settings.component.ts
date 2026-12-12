import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, WritableSignal, computed, effect, inject, signal } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';

import { ProfileApi } from '../../core/api/profile.api';

import { I18nService, Lang } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { ROLE_KEYS, Role, WEB_ROLES } from '../../core/models/role.model';
import { SCHOOLS } from '../../core/models/school.model';
import { AuthService } from '../../core/services/auth.service';
import { ThemeChoice, ThemeService } from '../../core/services/theme.service';
import { TokenStorageService } from '../../core/services/token-storage.service';
import { PortalDirective } from '../../shared/directives/portal.directive';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';

type Tab = 'account' | 'schools';

const NOTIF_KEY = 'delibero.notif.';

/**
 * Settings (user's photo of 8 Dec 2026): the account of the person (profile, security, notifications,
 * appearance, language, sign out) and, for the Administrator, the settings of each school. Divided sections.
 */
@Component({
  selector: 'app-settings',
  imports: [PageHeaderComponent, IconComponent, TranslatePipe, ReactiveFormsModule, PortalDirective],
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SettingsComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly i18n = inject(I18nService);
  readonly theme = inject(ThemeService);

  readonly isAdmin = this.auth.hasAnyRole(['ADMIN']);
  readonly tab = signal<Tab>('account');

  private readonly profileApi = inject(ProfileApi);
  private readonly fb = inject(FormBuilder);
  private readonly document = inject(DOCUMENT);

  /** Shown name and e-mail: refreshed after the person edits their profile. */
  readonly name = signal(this.auth.getFullName());
  readonly email = signal(this.auth.getEmail());
  readonly initials = computed(() =>
    this.name()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]!.toUpperCase())
      .join('')
  );
  readonly roles: Role[] = WEB_ROLES.filter((r) => inject(TokenStorageService).getRoles().includes(r));
  readonly roleKeys = ROLE_KEYS;

  readonly notifications = ['jury', 'parameters', 'resits', 'closed'].map((key) => ({ key, on: signal(this.readNotif(key)) }));

  /** Light or dark preview selected; "device" is a separate switch. */
  readonly followsDevice = computed(() => this.theme.choice() === 'system');

  readonly languages: { value: Lang; label: string }[] = [
    { value: 'en', label: 'English' },
    { value: 'fr', label: 'Français' }
  ];

  /** Schools of the signed-in administrator, from GET /me. Year, margin and rules have no backend yet: not shown. */
  readonly schools = signal<{ code: string; name: string }[]>([]);

  readonly toast = signal('');
  private timer?: ReturnType<typeof setTimeout>;

  readonly dialog = signal<'profile' | 'password' | null>(null);
  readonly saving = signal(false);
  readonly formError = signal('');

  readonly profileForm = this.fb.nonNullable.group({
    firstName: ['', Validators.required],
    lastName: ['', Validators.required]
  });

  readonly passwordForm = this.fb.nonNullable.group({
    current: ['', Validators.required],
    next: ['', [Validators.required, Validators.minLength(10), Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/)]],
    confirm: ['', Validators.required]
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.timer);
      this.document.documentElement.classList.remove('modal-open');
    });
    // A page transition would trap the fixed pop-up (see styles.scss).
    effect(() => this.document.documentElement.classList.toggle('modal-open', this.dialog() !== null));
    if (this.isAdmin) {
      this.profileApi.me().subscribe({
        next: (p) => this.schools.set(p.schools.map((code) => ({ code, name: (SCHOOLS as Record<string, string>)[code] ?? code }))),
        error: () => this.schools.set([])
      });
    }
  }

  openProfile(): void {
    this.formError.set('');
    this.dialog.set('profile');
    this.profileForm.reset();
    this.profileApi.me().subscribe({
      next: (p) => this.profileForm.reset({ firstName: p.firstName, lastName: p.lastName }),
      error: () => this.formError.set(this.i18n.t('settings.err.load'))
    });
  }

  openPassword(): void {
    this.formError.set('');
    this.passwordForm.reset();
    this.dialog.set('password');
  }

  closeDialog(): void {
    this.dialog.set(null);
  }

  saveProfile(): void {
    const v = this.profileForm.getRawValue();
    if (!v.firstName.trim() || !v.lastName.trim()) {
      return this.formError.set(this.i18n.t('settings.err.name'));
    }
    this.saving.set(true);
    this.profileApi.update({ firstName: v.firstName.trim(), lastName: v.lastName.trim() }).subscribe({
      next: (p) => {
        this.saving.set(false);
        const fullName = `${p.firstName} ${p.lastName}`.trim();
        this.auth.updateIdentity(p.email, fullName);
        this.name.set(fullName);
        this.email.set(p.email);
        this.closeDialog();
        this.show(this.i18n.t('settings.profileSaved'));
      },
      error: (err: unknown) => {
        this.saving.set(false);
        const status = err instanceof HttpErrorResponse ? err.status : 0;
        this.formError.set(this.i18n.t(status === 400 || status === 422 ? 'settings.err.name' : 'settings.err.save'));
      }
    });
  }

  savePassword(): void {
    const { current, next, confirm } = this.passwordForm.getRawValue();
    if (!current || !next || !confirm) {
      return this.formError.set(this.i18n.t('settings.err.fill'));
    }
    if (this.passwordForm.controls.next.invalid) {
      return this.formError.set(this.i18n.t(next.length < 10 ? 'settings.err.short' : 'settings.err.weak'));
    }
    if (next !== confirm) {
      return this.formError.set(this.i18n.t('settings.err.mismatch'));
    }
    this.saving.set(true);
    this.profileApi.changePassword(current, next).subscribe({
      next: (changed) => {
        this.auth.replaceToken(changed.accessToken);
        this.saving.set(false);
        this.closeDialog();
        this.show(this.i18n.t('settings.passwordSaved'));
      },
      error: (err: unknown) => {
        this.saving.set(false);
        const status = err instanceof HttpErrorResponse ? err.status : 0;
        this.formError.set(this.i18n.t(status === 400 || status === 422 ? 'settings.err.wrongPassword' : 'settings.err.save'));
      }
    });
  }

  pickTheme(choice: ThemeChoice, event: MouseEvent): void {
    this.theme.switchTo(choice, event);
  }

  toggleDevice(event: MouseEvent): void {
    this.theme.switchTo(this.followsDevice() ? (this.theme.isDark() ? 'dark' : 'light') : 'system', event);
  }

  toggleNotif(n: { key: string; on: WritableSignal<boolean> }): void {
    n.on.update((v) => !v);
    try {
      localStorage.setItem(NOTIF_KEY + n.key, n.on() ? '1' : '0');
    } catch {
      /* storage unavailable: keep the choice for this visit */
    }
  }

  signOut(): void {
    this.auth.logout();
    void this.router.navigateByUrl('/login');
  }

  private readNotif(key: string): boolean {
    try {
      return localStorage.getItem(NOTIF_KEY + key) !== '0';
    } catch {
      return true;
    }
  }

  private show(message: string): void {
    this.toast.set(message);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.toast.set(''), 3000);
  }
}
