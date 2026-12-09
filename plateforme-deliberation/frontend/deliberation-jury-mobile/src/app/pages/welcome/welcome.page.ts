import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { IonContent } from '@ionic/angular/standalone';

import { TranslatePipe } from '../../core/i18n/t.pipe';
import { AuthService } from '../../core/services/auth.service';
import { IconDirective } from '../../shared/components/icon.directive';

const ONBOARDED = 'delibero.onboarded';

interface Step {
  key: string;
  icon: string;
}

/**
 * Launch screen, then a short onboarding the first time (reference "Payora", screens 01 and 02).
 * Afterwards the app goes straight to the sign-in, or to Home when the session is still open.
 */
@Component({
  selector: 'app-welcome',
  imports: [IonContent, IconDirective, TranslatePipe],
  templateUrl: './welcome.page.html',
  styleUrl: './welcome.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class WelcomePage {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);

  readonly phase = signal<'splash' | 'intro'>('splash');
  readonly step = signal(0);
  readonly steps: Step[] = [
    { key: 'files', icon: 'files' },
    { key: 'decide', icon: 'check' },
    { key: 'record', icon: 'history' }
  ];

  constructor() {
    const timer = setTimeout(() => this.afterSplash(), 2200);
    inject(DestroyRef).onDestroy(() => clearTimeout(timer));
  }

  next(): void {
    if (this.step() < this.steps.length - 1) {
      this.step.update((s) => s + 1);
    } else {
      this.finish();
    }
  }

  finish(): void {
    try {
      localStorage.setItem(ONBOARDED, '1');
    } catch {
      /* storage unavailable: the onboarding shows again next time */
    }
    void this.router.navigateByUrl('/login', { replaceUrl: true });
  }

  private afterSplash(): void {
    if (this.auth.isAuthenticated()) {
      void this.router.navigateByUrl('/tabs/home', { replaceUrl: true });
      return;
    }
    let seen = false;
    try {
      seen = localStorage.getItem(ONBOARDED) === '1';
    } catch {
      seen = false;
    }
    if (seen) {
      void this.router.navigateByUrl('/login', { replaceUrl: true });
    } else {
      this.phase.set('intro');
    }
  }
}
