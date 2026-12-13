import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { IonContent } from '@ionic/angular/standalone';

import { ParametersApi } from '../../core/api/parameters.api';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { ResitMode, SessionParameters, ValidationParameters } from '../../core/models/parameters.model';
import { JurySession, parametersEditable, parametersLockKey } from '../../core/models/session.model';
import { BackNavigationService } from '../../core/services/back-navigation.service';
import { SessionService } from '../../core/services/session.service';
import { IconDirective } from '../../shared/components/icon.directive';

/**
 * Validation parameters of the current deliberation (UC-28, decision D11). Jury Chair only.
 * They can change only before the jury session or after it; the lock state is shown at the top.
 * Saving archives the previous set and recomputes the results.
 */
@Component({
  selector: 'app-parameters',
  imports: [IonContent, ReactiveFormsModule, IconDirective, TranslatePipe],
  templateUrl: './parameters.page.html',
  styleUrl: './parameters.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ParametersPage {
  private readonly api = inject(ParametersApi);
  private readonly history = inject(BackNavigationService);
  private readonly fb = inject(FormBuilder);
  readonly i18n = inject(I18nService);
  readonly sessions = inject(SessionService);

  readonly data = signal<SessionParameters | null>(null);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly toast = signal('');
  readonly resitModes: ResitMode[] = ['REPLACE', 'BEST'];

  readonly session = this.sessions.current;
  readonly editable = computed(() => {
    const s = this.session();
    return !!s && parametersEditable(s);
  });

  readonly form = this.fb.nonNullable.group({
    compensationEnabled: [true],
    compensationFloor: [7, [Validators.required, Validators.min(0), Validators.max(20)]],
    eliminationMark: [7, [Validators.required, Validators.min(0), Validators.max(20)]],
    passMark: [10, [Validators.required, Validators.min(0), Validators.max(20)]],
    minSemesterGpa: [2, [Validators.required, Validators.min(0), Validators.max(4)]],
    resitMode: ['REPLACE' as ResitMode],
    reason: ['', Validators.required]
  });

  constructor() {
    this.sessions.load();
    effect(() => {
      const s = this.session();
      const editable = this.editable();
      untracked(() => {
        if (s) {
          this.load(s);
        }
        if (editable) {
          this.form.enable();
        } else {
          this.form.disable();
        }
      });
    });
  }

  lockKey(s: JurySession): string {
    return parametersLockKey(s);
  }

  toggleCompensation(): void {
    const c = this.form.controls.compensationEnabled;
    c.setValue(!c.value);
  }

  setResitMode(mode: ResitMode): void {
    this.form.controls.resitMode.setValue(mode);
  }

  save(): void {
    const s = this.session();
    if (!s || !this.editable()) {
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error.set(this.i18n.t(this.form.controls.reason.invalid ? 'params.err.reason' : 'params.err.values'));
      return;
    }
    const { reason, ...parameters } = this.form.getRawValue();
    this.error.set('');
    this.saving.set(true);
    this.api.update(s.id, parameters as ValidationParameters, reason.trim()).subscribe((next) => {
      this.saving.set(false);
      this.apply(next);
      this.show(this.i18n.t('params.saved', { version: next.current.version }));
    });
  }

  back(): void {
    this.history.back();
  }

  /** History entries: translation key or the free text of the chair. */
  reasonText(reason: string): string {
    return reason.startsWith('params.') ? this.i18n.t(reason) : reason;
  }

  private load(s: JurySession): void {
    this.data.set(null);
    this.api.get(s.id).subscribe((d) => this.apply(d));
  }

  private apply(d: SessionParameters): void {
    this.data.set(d);
    this.form.reset({ ...d.current.parameters, reason: '' });
    if (!this.editable()) {
      this.form.disable();
    }
  }

  private show(message: string): void {
    this.toast.set(message);
    setTimeout(() => this.toast.set(''), 3200);
  }
}
