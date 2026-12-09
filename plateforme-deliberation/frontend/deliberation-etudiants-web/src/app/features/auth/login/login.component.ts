import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';

import { USE_MOCK_API } from '../../../core/config/api.config';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { MOCK_USERS } from '../../../core/mocks/mock-user-admin.api';
import { AuthService, LoginResponse, MobileOnlyAccountError } from '../../../core/services/auth.service';
import { GoogleSignInService } from '../../../core/services/google-sign-in.service';
import { IconComponent } from '../../../shared/components/icon/icon.component';

type View = 'signin' | 'forgot' | 'change';

/** Minimum length of a new password (same rule as the mobile app). */
export const MIN_PASSWORD_LENGTH = 10;

/**
 * Sign in, kept minimal (user's reference "Welcome back"): Google first, then e-mail and password (D6 bis).
 * Only accounts created by the Administrator can sign in, with Google as with a password.
 * "Forgot password?" asks for a reset link by e-mail. A temporary password must be changed at the first sign-in.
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

  readonly view = signal<View>('signin');
  readonly loading = signal(false);
  readonly errorKey = signal('');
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
  /** Account picker shown by "Continue with Google" while the app runs on the mock API. */
  readonly pickerOpen = signal(false);
  readonly mockAccounts = MOCK_USERS.filter((u) => u.active);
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
    newPassword: ['', [Validators.required, Validators.minLength(MIN_PASSWORD_LENGTH)]],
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
    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(() => {
      this.loading.set(false);
      clearInterval(this.countdown);
    });
  }

  submit(): void {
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

  /** "Continue with Google": the Google popup, or the account picker of the mock API. */
  continueWithGoogle(): void {
    this.errorKey.set('');
    if (USE_MOCK_API) {
      this.pickerOpen.set(true);
      return;
    }
    if (!this.google.configured) {
      this.errorKey.set('login.error.google');
      return;
    }
    this.google
      .requestIdToken()
      .then((token) => this.signInWithGoogle(token))
      .catch(() => this.errorKey.set('login.error.google'));
  }

  pickAccount(email: string): void {
    this.pickerOpen.set(false);
    this.signInWithGoogle(`mock:${email}`);
  }

  private signInWithGoogle(idToken: string): void {
    this.loading.set(true);
    this.auth.loginWithGoogle(idToken, this.remember()).subscribe({
      next: () => {
        this.loading.set(false);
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

  resend(): void {
    if (this.resendIn() > 0) {
      return;
    }
    this.auth.requestPasswordReset(this.resetForm.controls.email.value).subscribe({
      next: () => this.startCountdown(),
      error: () => this.startCountdown()
    });
  }

  /** d.essomba@saintjean.cm becomes d••••••@saintjean.cm */
  masked(email: string): string {
    const [name, domain] = email.split('@');
    return domain ? `${name.charAt(0)}${'•'.repeat(Math.max(3, name.length - 1))}@${domain}` : email;
  }

  backToSignIn(): void {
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
    return status === 403 ? 'login.error.deactivated' : 'login.error.server';
  }
}

function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}
