import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';

import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { AuthService, LoginResponse, MobileOnlyAccountError } from '../../../core/services/auth.service';
import { GoogleSignInService } from '../../../core/services/google-sign-in.service';
import { SchoolContextService } from '../../../core/services/school-context.service';
import { ThemeService } from '../../../core/services/theme.service';
import { IconComponent } from '../../../shared/components/icon/icon.component';

type View = 'signin' | 'forgot' | 'change' | 'reset';

/** Minimum length of a new password (same rule as the mobile app). */
export const MIN_PASSWORD_LENGTH = 10;

/**
 * Sign in, kept minimal (user's reference "Welcome back"): e-mail and password (D6 bis).
 * Only accounts created by the Administrator can sign in.
 * "Forgot password?" asks for a reset link by e-mail; the link (/reset-password?token=...) opens the "reset" view, where
 * the person chooses a new password and then signs in. A temporary password must be changed at the first sign-in.
 */
@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, IconComponent, TranslatePipe],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly google = inject(GoogleSignInService);
  private readonly schoolContext = inject(SchoolContextService);
  private readonly theme = inject(ThemeService);

  readonly view = signal<View>('signin');
  /** Single-use token of the reset link (kept here only: it is removed from the address bar at once). */
  private readonly resetToken = signal<string | null>(null);
  readonly isReset = computed(() => this.view() === 'reset');
  /** The reset link was refused (unknown, used or expired): offer to ask for a new one. */
  readonly linkInvalid = signal(false);
  readonly loading = signal(false);
  readonly errorKey = signal('');
  /** Values of the error text ({minutes} of the other device's session). */
  readonly errorParams = signal<Record<string, number>>({});
  /** Why the previous session ended (PB-07), shown above the form until the next attempt. */
  readonly endedKey = signal(endedMessage(inject(ActivatedRoute).snapshot.queryParamMap.get('expired')));
  readonly showPassword = signal(false);
  readonly resetSent = signal(false);
  /** The submit button turns into a round check before leaving the page. */
  readonly done = signal(false);
  /** Toggled on a failed attempt so the card shakes once. */
  readonly shake = signal(false);
  /** Seconds before the reset e-mail can be sent again. */
  readonly resendIn = signal(0);
  /** "Remember me": the session survives closing the browser. */
  readonly remember = signal(false);
  private pending: LoginResponse | null = null;
  private countdown: ReturnType<typeof setInterval> | undefined;

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required]
  });

  readonly resetForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]]
  });

  readonly changeForm = this.fb.nonNullable.group({
    // Same rules as the backend PasswordPolicy: 10+ characters here (8 on the server), upper, lower, digit.
    newPassword: ['', [Validators.required, Validators.minLength(MIN_PASSWORD_LENGTH), Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/)]],
    confirm: ['', Validators.required]
  });

  private readonly emailValue = toSignal(this.form.controls.email.valueChanges, { initialValue: '' });
  private readonly passwordValue = toSignal(this.form.controls.password.valueChanges, { initialValue: '' });
  private readonly resetEmailValue = toSignal(this.resetForm.controls.email.valueChanges, { initialValue: '' });
  private readonly newPasswordValue = toSignal(this.changeForm.controls.newPassword.valueChanges, { initialValue: '' });
  private readonly confirmValue = toSignal(this.changeForm.controls.confirm.valueChanges, { initialValue: '' });

  /** Live checks shown while typing (a green tick appears in the field). */
  readonly emailOk = computed(() => isEmail(this.emailValue()));
  readonly resetEmailOk = computed(() => isEmail(this.resetEmailValue()));
  readonly canSignIn = computed(() => this.emailOk() && this.passwordValue().length > 0);

  /** Password rules, ticked one by one while typing. Only the length is required. */
  readonly rules = computed(() => {
    const v = this.newPasswordValue();
    return [
      { key: 'login.rule.length', ok: v.length >= MIN_PASSWORD_LENGTH },
      { key: 'login.rule.upper', ok: /[A-Z]/.test(v) },
      { key: 'login.rule.digit', ok: /\d/.test(v) },
      { key: 'login.rule.special', ok: /[^A-Za-z0-9]/.test(v) }
    ];
  });
  readonly strength = computed(() => (this.newPasswordValue() ? this.rules().filter((r) => r.ok).length : 0));
  readonly strengthKey = computed(() => ['', 'login.strength.weak', 'login.strength.fair', 'login.strength.good', 'login.strength.strong'][this.strength()]);
  readonly passwordsMatch = computed(() => this.confirmValue().length > 0 && this.confirmValue() === this.newPasswordValue());

  constructor() {
    this.schoolContext.clear();
    this.theme.resetColor();
    const token = this.route.snapshot.queryParamMap.get('token');
    if (token) {
      this.resetToken.set(token);
      this.view.set('reset');
      // The token must not stay in the address bar (history, screenshots, Referer header).
      void this.router.navigate([], { queryParams: { token: null }, queryParamsHandling: 'merge', replaceUrl: true });
    }
    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(() => {
      this.loading.set(false);
      clearInterval(this.countdown);
    });
  }

  submit(): void {
    this.endedKey.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.errorKey.set('');
    this.auth.login(this.form.getRawValue(), this.remember()).subscribe({
      next: (response) => {
        this.loading.set(false);
        if (response.mustChangePassword) {
          this.pending = response;
          this.view.set('change');
                return;
        }
        this.finish();
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.errorKey.set(this.errorFor(err));
        this.bump();
      }
    });
  }

  openForgot(): void {
    this.resetForm.setValue({ email: this.form.controls.email.value });
    this.resetSent.set(false);
    this.errorKey.set('');
    this.view.set('forgot');
  }

  sendReset(): void {
    if (this.resetForm.invalid) {
      this.resetForm.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.auth.requestPasswordReset(this.resetForm.controls.email.value).subscribe({
      // Same answer whether the address exists or not.
      next: () => this.resetDone(),
      error: () => this.resetDone()
    });
  }

  saveNewPassword(): void {
    if (this.isReset()) {
      this.confirmReset();
      return;
    }
    if (this.changeForm.invalid || this.mismatch() || !this.pending) {
      this.changeForm.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.errorKey.set('');
    const temporary = this.form.controls.password.value;
    this.auth.completeFirstSignIn(this.pending, temporary, this.changeForm.controls.newPassword.value).subscribe({
      next: () => {
        this.loading.set(false);
        this.finish();
      },
      error: () => {
        this.loading.set(false);
        this.errorKey.set('login.error.server');
        this.bump();
      }
    });
  }

  /** Sets the new password with the token of the e-mailed link; the person then signs in with it. */
  private confirmReset(): void {
    const token = this.resetToken();
    if (this.changeForm.invalid || this.mismatch() || this.changeForm.controls.confirm.value !== this.changeForm.controls.newPassword.value || !token) {
      this.changeForm.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.errorKey.set('');
    this.linkInvalid.set(false);
    this.auth.confirmPasswordReset(token, this.changeForm.controls.newPassword.value).subscribe({
      next: () => {
        this.loading.set(false);
        this.resetToken.set(null);
        this.done.set(true);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        if (resetLinkRefused(err)) {
          this.linkInvalid.set(true);
          this.errorKey.set('login.resetPwd.invalid');
        } else {
          this.errorKey.set(err instanceof HttpErrorResponse && err.status === 400 ? 'login.resetPwd.weak' : 'login.error.server');
        }
        this.bump();
      }
    });
  }

  /** From the reset page: go to the sign-in page. */
  goToSignIn(): void {
    void this.router.navigateByUrl('/login');
  }

  /** The link was refused: back to the "forgot password" form, with the address field empty. */
  requestNewLink(): void {
    this.resetToken.set(null);
    this.linkInvalid.set(false);
    this.changeForm.reset();
    this.resetForm.reset();
    this.resetSent.set(false);
    this.errorKey.set('');
    this.view.set('forgot');
  }

  resend(): void {
    if (this.resendIn() > 0) {
      return;
    }
    this.auth.requestPasswordReset(this.resetForm.controls.email.value).subscribe({
      next: () => this.startCountdown(),
      error: () => this.startCountdown()
    });
  }

  /** d.essomba@university.edu becomes d••••••@university.edu */
  masked(email: string): string {
    const [name, domain] = email.split('@');
    return domain ? `${name.charAt(0)}${'•'.repeat(Math.max(3, name.length - 1))}@${domain}` : email;
  }

  backToSignIn(): void {
    if (this.isReset()) {
      this.goToSignIn();
      return;
    }
    this.pending = null;
    this.changeForm.reset();
    this.form.controls.password.reset();
    this.errorKey.set('');
    this.view.set('signin');
  }

  invalid(control: AbstractControl): boolean {
    return control.invalid && control.touched;
  }

  mismatch(): boolean {
    const { newPassword, confirm } = this.changeForm.controls;
    return confirm.touched && confirm.value !== newPassword.value;
  }

  private resetDone(): void {
    this.loading.set(false);
    this.resetSent.set(true);
    this.startCountdown();
  }

  private startCountdown(): void {
    clearInterval(this.countdown);
    this.resendIn.set(30);
    this.countdown = setInterval(() => {
      this.resendIn.update((s) => s - 1);
      if (this.resendIn() <= 0) {
        clearInterval(this.countdown);
      }
    }, 1000);
  }

  private bump(): void {
    this.shake.set(false);
    requestAnimationFrame(() => this.shake.set(true));
  }

  /** The button becomes a round check, then the app opens. */
  private finish(): void {
    this.schoolContext.load();
    this.done.set(true);
    setTimeout(() => this.goHome(), 650);
  }

  private goHome(): void {
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl') ?? '/';
    void this.router.navigateByUrl(returnUrl);
  }

  private errorFor(err: unknown): string {
    if (err instanceof MobileOnlyAccountError) {
      return 'login.error.mobileOnly';
    }
    const status = err instanceof HttpErrorResponse ? err.status : -1;
    if (status === 401 || status === 400) {
      return 'login.error.credentials';
    }
    if (status === 423) {
      return 'login.error.locked';
    }
    const minutes = otherDeviceMinutes(err);
    if (minutes !== null) {
      this.errorParams.set({ minutes });
      return 'login.error.otherDevice';
    }
    // Only the backend's own "account disabled" answer says deactivated; any other 403 (CORS, proxy...) is a server problem.
    return status === 403 && accountDisabled(err) ? 'login.error.deactivated' : 'login.error.server';
  }
}

/** 409 ALREADY_SIGNED_IN: the account is signed in on another device. Gives the minutes after which that session ends. */
function otherDeviceMinutes(err: unknown): number | null {
  const body = err instanceof HttpErrorResponse && err.status === 409 ? (err.error as { details?: unknown } | null) : null;
  const details = Array.isArray(body?.details) ? (body.details as unknown[]).map(String) : [];
  if (!details.includes('ALREADY_SIGNED_IN')) {
    return null;
  }
  const minutes = Number(details.find((d) => d.startsWith('idleMinutes:'))?.slice('idleMinutes:'.length));
  return Number.isFinite(minutes) && minutes > 0 ? minutes : 30;
}

/** The backend answers 400 with details [INVALID_RESET_TOKEN] for an unknown, used or expired link. */
function resetLinkRefused(err: unknown): boolean {
  const body = err instanceof HttpErrorResponse ? (err.error as { details?: unknown } | null) : null;
  return Array.isArray(body?.details) && body.details.includes('INVALID_RESET_TOKEN');
}

function accountDisabled(err: unknown): boolean {
  const body = err instanceof HttpErrorResponse ? (err.error as { details?: unknown } | null) : null;
  const details = body?.details;
  return Array.isArray(details) && details.includes('ACCOUNT_DISABLED');
}

function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

/** ?expired=idle: signed out after inactivity; ?expired=ended: the server closed the session (PB-07). */
function endedMessage(reason: string | null): string {
  return reason === 'idle' ? 'login.ended.idle' : reason === 'ended' ? 'login.ended.other' : '';
}
