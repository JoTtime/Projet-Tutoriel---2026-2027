import { ChangeDetectionStrategy, Component, DestroyRef, WritableSignal, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { I18nService, Lang } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { ROLE_KEYS, Role, WEB_ROLES } from '../../core/models/role.model';
import { AuthService } from '../../core/services/auth.service';
import { ThemeChoice, ThemeService } from '../../core/services/theme.service';
import { TokenStorageService } from '../../core/services/token-storage.service';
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
  imports: [PageHeaderComponent, IconComponent, TranslatePipe],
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

  readonly name = this.auth.getFullName();
  readonly email = this.auth.getEmail();
  readonly initials = this.auth.getInitials();
  readonly roles: Role[] = WEB_ROLES.filter((r) => inject(TokenStorageService).getRoles().includes(r));
  readonly roleKeys = ROLE_KEYS;

  readonly notifications = ['jury', 'parameters', 'resits', 'closed'].map((key) => ({ key, on: signal(this.readNotif(key)) }));

  /** Light or dark preview selected; "device" is a separate switch. */
  readonly followsDevice = computed(() => this.theme.choice() === 'system');

  readonly languages: { value: Lang; label: string }[] = [
    { value: 'en', label: 'English' },
    { value: 'fr', label: 'Français' }
  ];

  readonly schools = [
    { code: 'SJI', name: 'Saint Jean Ingénieur', year: '2025/2026', margin: '42–44', rules: 4 },
    { code: 'SJM', name: 'Saint Jean Management', year: '2025/2026', margin: '42–44', rules: 2 }
  ];

  readonly toast = signal('');
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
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

  changePassword(): void {
    this.show(this.i18n.t('settings.passwordMock'));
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
