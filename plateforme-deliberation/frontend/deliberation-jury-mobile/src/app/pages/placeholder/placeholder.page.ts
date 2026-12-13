import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { IonContent } from '@ionic/angular/standalone';

import { TranslatePipe } from '../../core/i18n/t.pipe';
import { BackNavigationService } from '../../core/services/back-navigation.service';
import { SessionService } from '../../core/services/session.service';
import { IconDirective } from '../../shared/components/icon.directive';

/** Icon of each screen; titles and texts are in the translation files (screen.<key>.*). */
const ICONS: Record<string, string> = {
  summary: 'bars',
  proposals: 'doc',
  borderline: 'target',
  decisions: 'check',
  recommendations: 'chat',
  files: 'files',
  validation: 'shield'
};

/** Screens of the jury app that come after the three screens of the mock-ups. */
@Component({
  selector: 'app-placeholder',
  imports: [IonContent, IconDirective, TranslatePipe],
  template: `
    <ion-content>
      <div class="ph2">
        <button class="bk" type="button" [attr.aria-label]="'common.back' | t" (click)="back()"><svg class="i" icon="chev"></svg></button>
        <h1>{{ 'screen.' + screen() + '.title' | t }}</h1>
      </div>
      <div class="pgb" [class.tabbed]="inTabs()">
        <div class="card">
          <span class="si"><svg class="i" [icon]="icon()"></svg></span>
          <p class="lead">{{ 'screen.' + screen() + '.text' | t }}</p>
          @if (session(); as s) {
            <p class="ses"><b>{{ s.tag }}</b>{{ s.title }} · {{ s.academicYear }}</p>
          }
        </div>
        <p class="nt todo">{{ 'screen.todo' | t }}</p>
      </div>
    </ion-content>
  `,
  styles: `
    .card {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 18px;
      border-radius: 18px;
      background: var(--m-card);
      box-shadow: var(--m-raise);
    }

    .si {
      background: var(--m-sky);
    }

    .lead {
      margin: 0;
      font-size: 15.5px;
      font-weight: 600;
      line-height: 1.35;
    }

    .ses {
      margin: 0;
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      color: var(--muted);

      b {
        background: var(--m-sky);
        color: var(--blue);
        border-radius: 9px;
        padding: 3px 7px;
        font-size: 12.5px;
      }
    }

    .todo {
      padding: 12px 14px;
      border-radius: 14px;
      background: var(--m-card-2);
    }

    .tabbed {
      padding-bottom: var(--nav-space);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PlaceholderPage {
  private readonly history = inject(BackNavigationService);
  private readonly sessions = inject(SessionService);

  /** Route parameter (/screen/:key) or route data (tabs Files and Validation). */
  readonly key = input<string>('summary');
  readonly screen = computed(() => (this.key() in ICONS ? this.key() : 'summary'));
  readonly icon = computed(() => ICONS[this.screen()]!);
  readonly inTabs = computed(() => this.key() === 'files' || this.key() === 'validation');
  readonly session = this.sessions.current;

  constructor() {
    this.sessions.load();
  }

  back(): void {
    this.history.back();
  }
}
