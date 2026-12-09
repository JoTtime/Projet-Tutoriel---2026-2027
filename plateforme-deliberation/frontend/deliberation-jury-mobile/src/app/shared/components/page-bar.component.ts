import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Router } from '@angular/router';

import { TranslatePipe } from '../../core/i18n/t.pipe';
import { IconDirective } from './icon.directive';

/**
 * Header of every screen except Home (reference "smart home", second screen):
 * a round back button, the title in the middle, room for one action on the right.
 * Back goes to the previous screen, or to Home when the screen was opened directly.
 */
@Component({
  selector: 'app-page-bar',
  imports: [IconDirective, TranslatePipe],
  template: `
    <header class="pb" [class.on-photo]="onPhoto()">
      <button class="rb" type="button" [attr.aria-label]="'common.back' | t" (click)="back()">
        <svg class="i" icon="chev"></svg>
      </button>
      <h1>{{ title() }}</h1>
      <div class="act"><ng-content /></div>
    </header>
  `,
  styles: `
    :host {
      display: block;
    }

    .pb {
      display: grid;
      grid-template-columns: 44px 1fr 44px;
      align-items: center;
      gap: 8px;
      padding: calc(12px + var(--safe-top)) 16px 10px;
      animation: bar-in 0.7s var(--ease) both;
    }

    h1 {
      margin: 0;
      text-align: center;
      font-size: 17px;
      font-weight: 600;
      letter-spacing: -0.01em;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .rb {
      width: 44px;
      height: 44px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      background: var(--m-card);
      color: var(--text);
      box-shadow: var(--m-raise);
      transition: transform 0.35s var(--ease-spring);

      &:active {
        transform: scale(0.9);
      }

      .i {
        width: 20px;
        height: 20px;
        transform: rotate(90deg);
      }
    }

    .act {
      display: grid;
      justify-items: end;
    }

    .on-photo {
      color: #fff;

      h1 {
        color: #fff;
      }

      .rb {
        background: rgba(255, 255, 255, 0.18);
        color: #fff;
        box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.3);
        backdrop-filter: blur(10px);
      }
    }

    @keyframes bar-in {
      from {
        opacity: 0;
        transform: translateY(-8px);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PageBarComponent {
  readonly title = input.required<string>();
  /** White text and glass button, for a screen with a photo behind the header. */
  readonly onPhoto = input(false);

  private readonly location = inject(Location);
  private readonly router = inject(Router);

  back(): void {
    if (window.history.length > 1 && this.router.navigated) {
      this.location.back();
    } else {
      void this.router.navigateByUrl('/tabs/home');
    }
  }
}
