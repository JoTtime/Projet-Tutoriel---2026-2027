import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, linkedSignal, viewChild } from '@angular/core';
import { Router } from '@angular/router';

import { I18nService, Lang } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { DrawerService } from '../../core/services/drawer.service';
import { SessionService } from '../../core/services/session.service';
import { IconDirective } from './icon.directive';

/**
 * Dark side drawer (reference photo: drawer with sections and the page turned in 3D behind it).
 * Who is signed in at the top, the sessions, then the settings (the pages are in the bottom bar). It sits under the page:
 * the page itself moves away to reveal it.
 */
@Component({
  selector: 'app-side-drawer',
  imports: [IconDirective, TranslatePipe],
  template: `
    <aside class="dw" [class.on]="drawer.open()" [attr.aria-hidden]="!drawer.open()" [attr.inert]="drawer.open() ? null : ''">
      <div class="who">
        <b class="av">{{ who().initials }}</b>
        <span><strong>{{ who().name }}</strong>{{ who().roleKey | t }}</span>
        <button class="x" type="button" [attr.aria-label]="'common.close' | t" (click)="drawer.hide()">
          <svg class="i" icon="x"></svg>
        </button>
      </div>

      <p class="sec" style="--k: 1">{{ 'drawer.sessions' | t }}</p>
      <div class="list" role="radiogroup" [attr.aria-label]="'home.sessions' | t">
        @for (s of sessions.sessions(); track s.id; let i = $index) {
          @let on = s.id === sessions.current()?.id;
          <button class="row" type="button" role="radio" [attr.aria-checked]="on" [class.on]="on" [style.--k]="i + 2" (click)="choose(s.id)">
            <b class="tg">{{ s.tag }}</b>
            <span class="t">{{ s.title }}<small>{{ s.academicYear }}{{ s.status === 'ARCHIVEE' ? ' · ' + ('home.previousYear' | t) : '' }}</small></span>
            @if (on) {
              <svg class="i ck" icon="check"></svg>
            }
          </button>
        }
      </div>

      <p class="sec" [style.--k]="sessions.sessions().length + 2">{{ 'drawer.settings' | t }}</p>
      <div class="list">
        @if (who().chair) {
          <button class="row" type="button" [style.--k]="sessions.sessions().length + 3" (click)="go('/parameters')">
            <svg class="i" icon="sliders"></svg>
            <span class="t">{{ 'params.title' | t }}</span>
          </button>
        }
        <div class="row" [style.--k]="sessions.sessions().length + 4">
          <svg class="i" icon="globe"></svg>
          <span class="t">{{ 'drawer.language' | t }}</span>
          <span class="seg" role="radiogroup" [attr.aria-label]="'drawer.language' | t" [class.second]="shownLang() === 'fr'">
            <i #thumb class="thumb" aria-hidden="true"></i>
            <button type="button" role="radio" [attr.aria-checked]="shownLang() === 'en'" [class.on]="shownLang() === 'en'" (click)="useLang('en')">EN</button>
            <button type="button" role="radio" [attr.aria-checked]="shownLang() === 'fr'" [class.on]="shownLang() === 'fr'" (click)="useLang('fr')">FR</button>
          </span>
        </div>
        <button
          class="row"
          type="button"
          role="switch"
          [attr.aria-checked]="shownDark()"
          [style.--k]="sessions.sessions().length + 5"
          (click)="toggleTheme($event)"
        >
          <svg class="i" [icon]="shownDark() ? 'moon' : 'sun'"></svg>
          <span class="t">{{ 'drawer.dark' | t }}</span>
          <span class="sw" [class.on]="shownDark()" aria-hidden="true"><i></i></span>
        </button>
      </div>

      <button class="row out" type="button" [style.--k]="sessions.sessions().length + 6" (click)="signOut()">
        <svg class="i" icon="out"></svg>
        <span class="t">{{ 'drawer.signOut' | t }}</span>
      </button>

      <div class="foot">
        <img src="assets/images/iusj-badge.png" alt="" />
        <span>Institut Universitaire Saint Jean</span>
      </div>
    </aside>
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      z-index: 0;
      display: block;
    }

    .dw {
      position: absolute;
      inset: 0;
      width: 74%;
      padding: calc(22px + var(--safe-top, 0px)) 20px calc(22px + var(--safe-bottom, 0px));
      display: flex;
      flex-direction: column;
      color: var(--text);
      overflow-y: auto;
      visibility: hidden;
      transition: visibility 0s 0.38s;
    }

    .dw.on {
      visibility: visible;
      transition: none;
    }

    /* Smooth, lightweight reveal */
    .who,
    .sec,
    .row,
    .foot {
      opacity: 0;
      transform: translateX(-14px);
      transition:
        opacity 0.22s ease-out,
        transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
    }

    .on .who,
    .on .sec,
    .on .row,
    .on .foot {
      opacity: 1;
      transform: none;
      transition:
        opacity 0.28s 0.05s ease-out,
        transform 0.34s 0.05s cubic-bezier(0.22, 1, 0.36, 1);
    }

    .who {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 26px;

      .av {
        width: 44px;
        height: 44px;
        border-radius: 50%;
        display: grid;
        place-items: center;
        background: var(--m-card);
        font-size: 14px;
        flex: none;
      }

      span {
        flex: 1;
        min-width: 0;
        font-size: 13px;
        color: var(--muted);
        line-height: 1.35;
      }

      strong {
        display: block;
        font-size: 16px;
        font-weight: 600;
        color: var(--text);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
    }

    .x {
      width: 44px;
      height: 44px;
      border-radius: 50%;
      border: 0;
      background: var(--m-card);
      color: var(--text);
      box-shadow: var(--m-raise);
      display: grid;
      place-items: center;
      flex: none;
      transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);

      &:active {
        transform: scale(0.9) rotate(90deg);
      }

      .i {
        width: 20px;
        height: 20px;
        stroke-width: 2.4;
      }
    }

    .sec {
      margin: 8px 4px 4px;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--muted);
    }

    .list {
      margin-bottom: 14px;
    }

    .row {
      position: relative;
      width: 100%;
      display: flex;
      align-items: center;
      gap: 14px;
      min-height: 52px;
      padding: 8px 12px;
      border: 0;
      border-bottom: 1px solid var(--m-row-line);
      background: none;
      color: var(--text);
      font: 600 15px var(--font-text);
      text-align: left;

      &::before {
        content: '';
        position: absolute;
        inset: 3px 0;
        border-radius: 12px;
        background: var(--blue);
        transform: scaleX(0.6);
        opacity: 0;
        transition:
          transform 0.4s cubic-bezier(0.22, 1, 0.36, 1),
          opacity 0.25s;
        z-index: -1;
      }

      &.on {
        border-bottom-color: transparent;
        color: #fff;
      }

      &.on .tg {
        background: rgba(255, 255, 255, 0.22);
        color: #fff;
      }

      &.on small {
        color: rgba(255, 255, 255, 0.82);
      }

      &.on::before {
        transform: none;
        opacity: 1;
      }

      &:active::before {
        opacity: 0.6;
        transform: none;
      }

      > .i {
        width: 22px;
        height: 22px;
        color: var(--muted);
        flex: none;
      }

      &.on > .i {
        color: #fff;
      }

      .tg {
        width: 34px;
        height: 28px;
        border-radius: 8px;
        display: grid;
        place-items: center;
        background: var(--m-card);
        font-size: 12px;
        flex: none;
      }

      .t {
        flex: 1;
        min-width: 0;
        line-height: 1.3;
      }

      small {
        display: block;
        font-size: 12px;
        font-weight: 500;
        color: var(--muted);
      }

      &.on small {
        color: var(--muted);
      }

      .ck {
        width: 18px;
        height: 18px;
        stroke-width: 2.6;
      }

      em {
        font-style: normal;
        font-size: 11px;
        font-weight: 700;
        min-width: 22px;
        height: 22px;
        padding: 0 6px;
        border-radius: 11px;
        background: var(--red);
        display: grid;
        place-items: center;
      }
    }

    .list .row {
      isolation: isolate;
    }

    /* Language: a white thumb slides from EN to FR (and stretches on the way); the texts change once it is there */
    .seg {
      position: relative;
      display: inline-grid;
      grid-template-columns: 1fr 1fr;
      padding: 3px;
      border-radius: 12px;
      background: var(--m-card);
      isolation: isolate;

      .thumb {
        position: absolute;
        top: 3px;
        bottom: 3px;
        left: 3px;
        width: calc(50% - 3px);
        border-radius: 9px;
        background: #fff;
        box-shadow:
          0 1px 2px rgba(15, 22, 41, 0.14),
          0 4px 10px -4px rgba(15, 22, 41, 0.3);
        transition: transform 0.42s cubic-bezier(0.34, 1.3, 0.64, 1);
        z-index: -1;
      }

      &.second .thumb {
        transform: translateX(100%);
      }

      button {
        height: 28px;
        min-width: 40px;
        border-radius: 9px;
        background: none;
        font-size: 12px;
        font-weight: 700;
        color: var(--muted);
        transition: color 0.3s var(--ease);

        &.on {
          color: #0f1629;
        }
      }
    }

    .sw {
      width: 44px;
      height: 26px;
      border-radius: 13px;
      background: var(--m-line);
      position: relative;
      flex: none;
      transition: background-color 0.3s var(--ease);

      /* the knob moves first; the theme changes once it is there (see toggleTheme) */
      i {
        position: absolute;
        top: 3px;
        left: 3px;
        width: 20px;
        height: 20px;
        border-radius: 50%;
        background: #fff;
        transition: transform 0.32s cubic-bezier(0.34, 1.3, 0.64, 1);
      }

      &.on {
        background: var(--blue);

        i {
          transform: translateX(18px);
        }
      }
    }

    .out {
      margin-top: 6px;
      border-bottom: 0;
      color: var(--danger);

      > .i {
        color: var(--danger);
      }
    }

    .foot {
      margin-top: auto;
      display: flex;
      align-items: center;
      gap: 10px;
      padding-top: 16px;
      font-size: 12px;
      color: var(--muted);

      img {
        height: 44px;
        border-radius: 10px;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SideDrawerComponent {
  private readonly auth = inject(AuthService);
  readonly i18n = inject(I18nService);
  readonly theme = inject(ThemeService);
  private readonly router = inject(Router);
  readonly drawer = inject(DrawerService);
  readonly sessions = inject(SessionService);

  /** What the switches show: they move at once, the change itself follows once they are in place. */
  protected readonly shownLang = linkedSignal(() => this.i18n.lang());
  protected readonly shownDark = linkedSignal(() => this.theme.isDark());
  private readonly thumb = viewChild<ElementRef<HTMLElement>>('thumb');
  private langTimer?: ReturnType<typeof setTimeout>;
  private themeTimer?: ReturnType<typeof setTimeout>;

  // Read when the drawer opens: the drawer exists before anyone signs in.
  protected readonly who = computed(() => {
    this.drawer.open();
    this.auth.identityVersion();
    const full = this.auth.getFullName();
    const chair = this.auth.isChair();
    return {
      roleKey: this.auth.getRoleKey(),
      initials: full
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]!.toUpperCase())
        .join(''),
      name: full,
      chair
    };
  });

  /** The thumb slides (stretching on the way), then every text of the app changes language. */
  useLang(lang: Lang): void {
    if (lang === this.shownLang()) {
      return;
    }
    this.shownLang.set(lang);
    this.thumb()?.nativeElement.animate?.(
      [{ scale: '1 1' }, { scale: '1.35 0.86', offset: 0.45 }, { scale: '1 1' }],
      { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
    );
    clearTimeout(this.langTimer);
    this.langTimer = setTimeout(() => this.i18n.use(lang), 360);
  }

  /**
   * The knob slides first, then the new theme opens as a circle from it. Changing the theme redraws the whole app
   * (one heavy frame): done while nothing moves, the knob never stops half-way.
   */
  toggleTheme(event: MouseEvent): void {
    const dark = !this.shownDark();
    this.shownDark.set(dark);
    const from = { clientX: event.clientX, clientY: event.clientY };
    clearTimeout(this.themeTimer);
    this.themeTimer = setTimeout(() => this.theme.switchTo(dark ? 'dark' : 'light', from), 340);
  }

  signOut(): void {
    this.drawer.hide();
    this.auth.logout();
    setTimeout(() => void this.router.navigateByUrl('/login', { replaceUrl: true }), 300);
  }

  choose(id: number): void {
    this.sessions.select(id);
    setTimeout(() => this.drawer.hide(), 220);
  }

  go(url: string): void {
    this.drawer.hide();
    setTimeout(() => void this.router.navigateByUrl(url), 120);
  }
}
