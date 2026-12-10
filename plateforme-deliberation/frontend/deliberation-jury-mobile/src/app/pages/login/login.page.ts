import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { IonContent } from '@ionic/angular/standalone';

import { TranslatePipe } from '../../core/i18n/t.pipe';
import { MOCK_ACCOUNTS } from '../../core/mocks/mock-auth.api';
import { AuthService, LoginResponse, WebOnlyAccountError } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { BrandComponent } from '../../shared/components/brand.component';
import { IconDirective } from '../../shared/components/icon.directive';

type View = 'signin' | 'forgot' | 'change';

/** Minimum length of a new password (same rule as the web platform). */
export const MIN_PASSWORD_LENGTH = 10;

/**
 * Sign in, minimal (user's reference "Welcome back", option B): a photo on top with the logo then the name,
 * a sheet below with Google first, then e-mail and password (D6 bis). Only the jury roles may use the app.
 * "Forgot password?" asks for a reset link by e-mail; a temporary password must be changed at the first sign-in.
 */
@Component({
  selector: 'app-login',
  imports: [IonContent, ReactiveFormsModule, IconDirective, BrandComponent, TranslatePipe],
  templateUrl: './login.page.html',
  styleUrl: './login.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LoginPage {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly theme = inject(ThemeService);

  readonly view = signal<View>('signin');
  readonly loading = signal(false);
  readonly done = signal(false);
  readonly shake = signal(false);
  readonly errorKey = signal('');
  readonly showPassword = signal(false);
  readonly resetSent = signal(false);
  readonly resendIn = signal(0);
  readonly pickerOpen = signal(false);
  readonly accounts = MOCK_ACCOUNTS;
  /** Shown when the 12-hour session has ended. */
  readonly expired = signal(inject(ActivatedRoute).snapshot.queryParamMap.has('expired'));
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

  readonly emailOk = computed(() => isEmail(this.emailValue()));
  readonly resetEmailOk = computed(() => isEmail(this.resetEmailValue()));
  readonly canSignIn = computed(() => this.emailOk() && this.passwordValue().length > 0);
  readonly rules = computed(() => {
    const v = this.newPasswordValue();
    return [
      { key: 'login.rule.length', ok: v.length >= MIN_PASSWORD_LENGTH },
      { key: 'login.rule.upper', ok: /[A-Z]/.test(v) },
      { key: 'login.rule.digit', ok: /\d/.test(v) },
      { key: 'login.rule.match', ok: this.passwordsMatch() }
    ];
  });
  readonly passwordsMatch = computed(() => this.confirmValue().length > 0 && this.confirmValue() === this.newPasswordValue());

  constructor() {
    this.theme.resetBrand();
    inject(DestroyRef).onDestroy(() => clearInterval(this.countdown));
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.errorKey.set('');
    this.expired.set(false);
    this.auth.login(this.form.getRawValue()).subscribe({
      next: (r) => {
        this.loading.set(false);
        if (r.mustChangePassword) {
          this.pending = r;
          this.view.set('change');
          return;
        }
        this.finish();
      },
      error: (err: unknown) => this.fail(err)
    });
  }

  /** "Continue with Google": the account picker of the mock API (Google's own popup once the backend is live). */
  continueWithGoogle(): void {
    this.errorKey.set('');
    this.pickerOpen.set(true);
  }

  pickAccount(email: string): void {
    this.pickerOpen.set(false);
    this.loading.set(true);
    this.auth.loginWithGoogle(`mock:${email}`).subscribe({
      next: () => {
        this.loading.set(false);
        this.finish();
      },
      error: (err: unknown) => this.fail(err)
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
    // Same answer whether the address exists or not.
    const done = (): void => {
      this.loading.set(false);
      this.resetSent.set(true);
      this.startCountdown();
    };
    this.auth.requestPasswordReset(this.resetForm.controls.email.value).subscribe({ next: done, error: done });
  }

  resend(): void {
    if (this.resendIn() === 0) {
      this.auth.requestPasswordReset(this.resetForm.controls.email.value).subscribe({ next: () => this.startCountdown() });
    }
  }

  masked(email: string): string {
    const [name, domain] = email.split('@');
    return domain ? `${name.charAt(0)}${'•'.repeat(Math.max(3, name.length - 1))}@${domain}` : email;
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

  private fail(err: unknown): void {
    this.loading.set(false);
    this.errorKey.set(this.errorFor(err));
    this.bump();
  }

  private bump(): void {
    this.shake.set(false);
    requestAnimationFrame(() => this.shake.set(true));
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

  /** The button becomes a round check, then Home opens. */
  private finish(): void {
    this.done.set(true);
    setTimeout(() => {
      this.form.reset();
      this.changeForm.reset();
      this.pending = null;
      this.view.set('signin');
      this.done.set(false);
      void this.router.navigateByUrl('/tabs/home', { replaceUrl: true });
    }, 650);
  }

  private errorFor(err: unknown): string {
    if (err instanceof WebOnlyAccountError) {
      return 'login.error.webOnly';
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
