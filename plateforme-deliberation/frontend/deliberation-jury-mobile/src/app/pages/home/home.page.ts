import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { IonContent } from '@ionic/angular/standalone';
import { filter, of, switchMap } from 'rxjs';

import { JurySessionApi } from '../../core/api/jury-session.api';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { JuryFile, STATE_COLORS } from '../../core/models/jury-file.model';
import { parametersEditable } from '../../core/models/session.model';
import { AuthService } from '../../core/services/auth.service';
import { DrawerService } from '../../core/services/drawer.service';
import { SessionService } from '../../core/services/session.service';
import { ThemeService } from '../../core/services/theme.service';
import { BellButtonComponent } from '../../shared/components/bell-button.component';
import { BrandComponent } from '../../shared/components/brand.component';
import { GlassDirective } from '../../shared/components/glass.directive';
import { IconDirective } from '../../shared/components/icon.directive';
import { SheetComponent } from '../../shared/components/sheet.component';

type Filter = 'all' | JuryFile['kind'];

/** Credits needed to pass the year. */
const THRESHOLD = 45;

/**
 * Jury home (user's reference of 8 Dec 2026, night), kept short:
 * - the welcome message on the light blue page, the campus drawn on the right, a blue shape rising to the top right;
 * - one blue card: the deliberation, the files left and decided, and the quick actions (outline icons, no coloured boxes);
 * - the next files to decide, then the two Jury Chair lines.
 * Tapping a file opens its details in a sheet that rises from the bottom.
 */
@Component({
  selector: 'app-home',
  imports: [IonContent, RouterLink, IconDirective, GlassDirective, BellButtonComponent, BrandComponent, SheetComponent, TranslatePipe],
  templateUrl: './home.page.html',
  styleUrl: './home.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HomePage {
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nService);
  private readonly api = inject(JurySessionApi);
  private readonly router = inject(Router);
  readonly sessions = inject(SessionService);
  readonly drawer = inject(DrawerService);
  readonly theme = inject(ThemeService);

  readonly stuck = signal(false);
  readonly isChair = this.auth.isChair();
  readonly colors = STATE_COLORS;
  readonly threshold = THRESHOLD;

  /** "Professor Nkoulou" for the Jury Chair, as in the mock-ups. */
  readonly displayName = computed(() => {
    const full = this.auth.getFullName();
    const last = full.split(/\s+/).slice(1).join(' ') || full;
    return this.isChair ? this.i18n.t('home.professor', { name: last }) : full;
  });


  private readonly sessionId$ = toObservable(computed(() => this.sessions.current()?.id ?? null));
  readonly files = toSignal(
    this.sessionId$.pipe(
      filter((id) => id !== null),
      switchMap((id) => (id === null ? of([]) : this.api.files(id)))
    ),
    { initialValue: [] as JuryFile[] }
  );
  readonly recent = toSignal(this.sessionId$.pipe(switchMap((id) => (id === null ? of([]) : this.api.recentDecisions(id)))), {
    initialValue: []
  });

  readonly filters: { key: Filter; label: string }[] = [
    { key: 'all', label: 'home.filter.all' },
    { key: 'borderline', label: 'home.filter.borderline' },
    { key: 'conditional', label: 'home.filter.conditional' },
    { key: 'debt', label: 'home.filter.debt' }
  ];
  readonly active = signal<Filter>('all');
  readonly shown = computed(() => {
    const f = this.active();
    return this.files().filter((x) => !x.decided && (f === 'all' || x.kind === f));
  });

  /** Quick actions of the deliberation card (reference: the quick actions of a finance app). */
  readonly quick = [
    { key: 'summary', icon: 'bars' },
    { key: 'proposals', icon: 'doc' },
    { key: 'borderline', icon: 'scale' },
    { key: 'decisions', icon: 'check-circle' }
  ];

  /** The next files to look at (the home stays short: the rest is on the Files tab). */
  readonly next = computed(() => this.shown().slice(0, 2));

  /** Icon of each decision in the history. */
  readonly stateIcon: Record<string, string> = {
    ADMIS: 'check',
    ADMIS_APRES_RATTRAPAGE: 'repeat',
    SOUS_CONDITION: 'warn',
    A_DELIBERER: 'gavel',
    AJOURNE: 'x',
    BLOQUE_POUR_DETTE: 'lock'
  };

  /** One segment per file of the session: the decided ones are filled. */
  readonly segs = computed(() => {
    const s = this.sessions.current();
    return Array.from({ length: s ? s.decisionsRecorded + s.undecidedFiles : 0 }, (_, i) => i);
  });

  readonly parametersOpen = computed(() => {
    const s = this.sessions.current();
    return !!s && parametersEditable(s);
  });

  /** File shown in the sheet. */
  readonly picked = signal<JuryFile | null>(null);
  /** Last file shown: keeps the sheet content while it slides down. */
  readonly sheetFile = signal<JuryFile | null>(null);

  /** 190 px down the page: once it has scrolled above the screen, the top bar gets its background. */
  private readonly mark = viewChild<ElementRef<HTMLElement>>('mark');
  private readonly sheet = viewChild(SheetComponent);

  constructor() {
    // An observer instead of scroll events: scroll events ran change detection on every frame and made the phone lag.
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const el = this.mark()?.nativeElement;
      if (!el || typeof IntersectionObserver === 'undefined') {
        return;
      }
      const observer = new IntersectionObserver(([entry]) => {
        this.stuck.set(!entry.isIntersecting && entry.boundingClientRect.top < 0);
      });
      observer.observe(el);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  count(f: Filter): number {
    return this.files().filter((x) => !x.decided && (f === 'all' || x.kind === f)).length;
  }

  initialsOf(name: string): string {
    return name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join('');
  }

  ago(iso: string): string {
    const m = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
    return m < 60 ? this.i18n.t('time.minutes', { n: Math.max(1, m) }) : this.i18n.t('time.hours', { n: Math.round(m / 60) });
  }

  open(file: JuryFile): void {
    this.sheetFile.set(file);
    this.picked.set(file);
  }

  closeSheet(): void {
    this.picked.set(null);
  }

  shortText(file: JuryFile): string {
    const gap = Math.max(0, this.threshold - file.annualCredits);
    return gap === 1 ? this.i18n.t('file.shortOne', { t: this.threshold }) : this.i18n.t('file.short', { n: gap, t: this.threshold });
  }

  record(): void {
    this.picked.set(null);
    this.sheet()?.hideNow();
    void this.router.navigate(['/screen', 'decisions']);
  }

}
