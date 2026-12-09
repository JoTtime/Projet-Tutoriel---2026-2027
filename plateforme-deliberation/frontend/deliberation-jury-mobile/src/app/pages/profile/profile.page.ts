import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, NgZone, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { IonContent, IonModal } from '@ionic/angular/standalone';

import { ProfileApi } from '../../core/api/profile.api';
import { I18nService, Lang } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { ActivityEntry, TrustedDevice } from '../../core/models/profile.model';
import { DeliberationStatus } from '../../core/models/session.model';
import { AuthService } from '../../core/services/auth.service';
import { NotificationCenterService } from '../../core/services/notification-center.service';
import { SessionService } from '../../core/services/session.service';
import { StatusBarService } from '../../core/services/status-bar.service';
import { ThemeChoice, ThemeService } from '../../core/services/theme.service';
import { BellButtonComponent } from '../../shared/components/bell-button.component';
import { IconDirective } from '../../shared/components/icon.directive';
import { slideIn, slideOut } from '../../shared/utils/overlay-animations';

type SubPage = 'details' | 'role' | 'sessions' | 'security' | 'activity';

/** Colour class of a session status chip. */
const STATUS_TONE: Record<DeliberationStatus, string> = {
  OUVERTE: 'a',
  PRE_DELIBEREE: '',
  EN_RATTRAPAGE: 'a',
  CLOTUREE: 't',
  ROUVERTE: 'a',
  ARCHIVEE: 'g'
};

/**
 * Profile (mock-up "Profile v8", Android look): photo header, settings groups, sub-pages and sign-out sheet.
 * Decision D15: no drawn signature (the chair signs the printed PV by hand) and no biometric unlock.
 */
@Component({
  selector: 'app-profile',
  imports: [IonContent, IonModal, ReactiveFormsModule, IconDirective, BellButtonComponent, TranslatePipe],
  templateUrl: './profile.page.html',
  styleUrl: './profile.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProfilePage {
  private readonly api = inject(ProfileApi);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly statusBar = inject(StatusBarService);
  private readonly fb = inject(FormBuilder);
  readonly i18n = inject(I18nService);
  readonly sessions = inject(SessionService);
  readonly center = inject(NotificationCenterService);

  readonly statusTone = STATUS_TONE;
  readonly profile = toSignal(this.api.me(this.auth.getEmail()));
  readonly isChair = this.auth.isChair();
  readonly roleKey = this.auth.getRoleKey();
  readonly lastName = computed(() => this.profile()?.lastName ?? '');
  /** "Professor" for the Jury Chair (as in the mock-ups), the first name otherwise. */
  readonly title = computed(() => (this.isChair ? this.i18n.t('profile.titleChair') : this.profile()?.firstName ?? ''));
  readonly initials = computed(() => {
    const p = this.profile();
    return p ? `${p.firstName[0] ?? ''}${p.lastName[0] ?? ''}`.toUpperCase() : '';
  });
  /** Language names are written in their own language. */
  readonly languages: { value: Lang; label: string }[] = [
    { value: 'en', label: 'English' },
    { value: 'fr', label: 'Français' }
  ];

  /** Scroll progress of the docked identity bar (0 to 1). */

  readonly page = signal<SubPage | null>(null);
  /** Small information shown in a sheet instead of a page. */
  readonly pop = signal<SubPage | null>(null);
  readonly popShown = signal<SubPage>('details');
  /** Content of the sub-page; kept while the page slides out. */
  readonly shown = signal<SubPage>('details');
  readonly signOutOpen = signal(false);
  readonly theme = inject(ThemeService);
  readonly themeOpen = signal(false);
  readonly themes: { value: ThemeChoice; icon: string }[] = [
    { value: 'light', icon: 'sun' },
    { value: 'dark', icon: 'moon' },
    { value: 'system', icon: 'phone' }
  ];
  readonly toast = signal('');

  readonly activity = signal<ActivityEntry[]>([]);
  readonly devices = signal<TrustedDevice[]>([]);

  readonly enterRight = slideIn('right');
  readonly leaveRight = slideOut('right');
  readonly enterBottom = slideIn('bottom');
  readonly leaveBottom = slideOut('bottom');

  readonly passwordForm = this.fb.nonNullable.group({
    current: ['', Validators.required],
    next: ['', [Validators.required, Validators.minLength(10)]],
    confirm: ['', Validators.required]
  });
  readonly passwordError = signal('');
  readonly savingPassword = signal(false);

  private toastTimer?: ReturnType<typeof setTimeout>;

  private readonly content = viewChild(IonContent);
  private readonly dock = viewChild<ElementRef<HTMLElement>>('dock');
  private readonly identity = viewChild<ElementRef<HTMLElement>>('identity');

  constructor() {
    this.sessions.load();
    // Scroll-linked header: the scroll is read outside Angular and only the CSS variable --p is written,
    // so scrolling does not run change detection on every frame (it made the phone lag).
    const zone = inject(NgZone);
    const destroyRef = inject(DestroyRef);
    let destroyed = false;
    destroyRef.onDestroy(() => (destroyed = true));
    afterNextRender(() => {
      const dock = this.dock()?.nativeElement;
      const identity = this.identity()?.nativeElement;
      void this.content()
        ?.getScrollElement()
        .then((scroller) => {
          // the page may be gone by the time Ionic hands over its scroll element
          if (destroyed || !dock) {
            return;
          }
          let last = -1;
          let frame = 0;
          const update = () => {
            frame = 0;
            const p = Math.round(Math.max(0, Math.min(1, (scroller.scrollTop - 70) / 100)) * 100) / 100;
            if (p !== last) {
              last = p;
              dock.style.setProperty('--p', String(p));
              identity?.style.setProperty('opacity', String(1 - Math.min(1, p * 1.6)));
            }
          };
          const onScroll = () => {
            if (!frame) {
              frame = requestAnimationFrame(update);
            }
          };
          zone.runOutsideAngular(() => scroller.addEventListener('scroll', onScroll, { passive: true }));
          destroyRef.onDestroy(() => {
            scroller.removeEventListener('scroll', onScroll);
            cancelAnimationFrame(frame);
          });
          update();
        });
    });
  }

  /** Back to Home (Profile is a tab: there is no other screen behind it). */
  back(): void {
    void this.router.navigateByUrl('/tabs/home');
  }

  open(page: SubPage): void {
    if (page === 'details' || page === 'role' || page === 'sessions') {
      this.popShown.set(page);
      this.pop.set(page);
      return;
    }
    this.shown.set(page);
    this.page.set(page);
    this.statusBar.set(false);
    if (page === 'activity' && this.activity().length === 0) {
      this.api.activity(this.isChair).subscribe((list) => this.activity.set(list));
    }
    if (page === 'security' && this.devices().length === 0) {
      this.api.devices().subscribe((list) => this.devices.set(list));
    }
  }

  closePage(): void {
    this.page.set(null);
    this.statusBar.set(true);
  }

  toggleNotifications(): void {
    this.center.setEnabled(!this.center.enabled());
  }

  setLanguage(lang: Lang): void {
    this.i18n.use(lang);
  }

  removeDevice(device: TrustedDevice): void {
    this.devices.update((list) => list.filter((d) => d.id !== device.id));
    this.showToast(this.i18n.t('profile.deviceRemoved', { name: device.name }));
  }

  changePassword(): void {
    const { current, next, confirm } = this.passwordForm.getRawValue();
    this.passwordError.set('');
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      this.passwordError.set(this.i18n.t(next.length < 10 ? 'profile.pwd.tooShort' : 'profile.pwd.fill'));
      return;
    }
    if (next !== confirm) {
      this.passwordError.set(this.i18n.t('profile.pwd.mismatch'));
      return;
    }
    this.savingPassword.set(true);
    this.api.changePassword(current, next).subscribe({
      next: () => {
        this.savingPassword.set(false);
        this.passwordForm.reset();
        this.showToast(this.i18n.t('profile.pwd.done'));
      },
      error: (err: unknown) => {
        this.savingPassword.set(false);
        this.passwordError.set(
          this.i18n.t(err instanceof HttpErrorResponse && err.status === 400 ? 'profile.pwd.wrong' : 'login.error.server')
        );
      }
    });
  }

  exportHistory(): void {
    this.showToast(this.i18n.t('profile.exportLater'));
  }

  signOut(): void {
    this.signOutOpen.set(false);
    this.auth.logout();
    void this.router.navigateByUrl('/login', { replaceUrl: true });
  }

  private showToast(message: string): void {
    clearTimeout(this.toastTimer);
    this.toast.set(message);
    this.toastTimer = setTimeout(() => this.toast.set(''), 3200);
  }

  /** Theme chosen in the sheet: the sheet closes, then the new theme opens as a circle from the tap. */
  pickTheme(choice: ThemeChoice, event: MouseEvent): void {
    this.themeOpen.set(false);
    const point = { clientX: event.clientX, clientY: event.clientY } as MouseEvent;
    setTimeout(() => this.theme.switchTo(choice, point), 380);
  }
}
