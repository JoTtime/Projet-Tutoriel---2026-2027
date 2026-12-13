import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  output,
  signal
} from '@angular/core';
import { NavigationStart, Router } from '@angular/router';
import { Platform } from '@ionic/angular/standalone';
import { Subscription, filter } from 'rxjs';

import { SwipeCloseDirective } from './swipe-close.directive';

/**
 * Sheet that rises from the bottom of the screen, over a dimmed page, to show details or to do something.
 * Close it with the scrim, the grab handle, a swipe down, the phone's back button or Escape;
 * it slides back down before it disappears.
 * The host is moved to <body> so the sheet always sits above the page and the bottom bar.
 */
@Component({
  selector: 'app-sheet',
  imports: [SwipeCloseDirective],
  template: `
    @if (shown()) {
      <div class="scrim" [class.out]="leaving()" (click)="close()" aria-hidden="true"></div>
      <section class="sheet" [class.out]="leaving()" role="dialog" aria-modal="true" [attr.aria-label]="label()" appSwipeClose (swipeClose)="close()">
        <button class="grab" type="button" [attr.aria-label]="closeLabel()" (click)="close()"><i></i></button>
        <ng-content />
      </section>
    }
  `,
  styles: `
    :host {
      position: fixed;
      inset: 0;
      z-index: 100;
      pointer-events: none;
    }

    .scrim {
      position: absolute;
      inset: 0;
      pointer-events: auto;
      background: rgba(14, 20, 40, 0.42);
      animation: fade-in 0.45s ease both;

      &.out {
        animation: fade-out 0.4s ease both;
      }
    }

    .sheet {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      max-height: 86%;
      overflow: auto;
      pointer-events: auto;
      padding: 6px 20px calc(22px + var(--safe-bottom));
      border-radius: 26px 26px 0 0;
      background: var(--m-card);
      color: var(--text);
      box-shadow: 0 -18px 40px -20px rgba(14, 20, 40, 0.45);
      animation: rise 0.62s var(--ease) both;

      &.out {
        animation: sink 0.42s cubic-bezier(0.4, 0, 1, 1) both;
      }
    }

    .grab {
      display: block;
      width: 100%;
      padding: 8px 0 12px;

      i {
        display: block;
        width: 40px;
        height: 4px;
        margin: 0 auto;
        border-radius: 2px;
        background: var(--m-line);
      }
    }

    @keyframes rise {
      from {
        transform: translateY(100%);
      }
    }

    @keyframes sink {
      to {
        transform: translateY(100%);
      }
    }

    @keyframes fade-in {
      from {
        opacity: 0;
      }
    }

    @keyframes fade-out {
      to {
        opacity: 0;
      }
    }
  `,
  host: { '(document:keydown.escape)': 'open() && close()' },
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SheetComponent {
  readonly open = input(false);
  readonly label = input('');
  readonly closeLabel = input('Close');
  readonly closed = output<void>();

  /** Still in the DOM while it slides down. */
  readonly shown = signal(false);
  readonly leaving = signal(false);
  private readonly cdr = inject(ChangeDetectorRef);
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    const host = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
    const router = inject(Router);
    afterNextRender(() => document.body.appendChild(host));

    const navSub = router.events.pipe(filter((e) => e instanceof NavigationStart)).subscribe(() => this.hideNow());
    // Phone's back button closes the open sheet (and nothing else): above Ionic's own overlays (100).
    const platform = inject(Platform);
    let backSub: Subscription | undefined;
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.timer);
      navSub.unsubscribe();
      backSub?.unsubscribe();
      host.remove();
    });

    effect(() => {
      if (this.open()) {
        backSub ??= platform.backButton.subscribeWithPriority(101, () => this.close());
      } else {
        backSub?.unsubscribe();
        backSub = undefined;
      }
    });

    effect(() => {
      if (this.open()) {
        clearTimeout(this.timer);
        this.leaving.set(false);
        this.shown.set(true);
      } else if (this.shown()) {
        this.leaving.set(true);
        this.timer = setTimeout(() => {
          this.shown.set(false);
          this.leaving.set(false);
          this.cdr.detectChanges();
        }, 420);
      }
    });
  }

  /** Immediately removes the sheet from DOM (e.g. before navigating away). */
  hideNow(): void {
    clearTimeout(this.timer);
    this.leaving.set(false);
    this.shown.set(false);
    this.cdr.detectChanges();
  }

  close(): void {
    if (!this.open()) {
      this.hideNow();
    }
    this.closed.emit();
  }
}
