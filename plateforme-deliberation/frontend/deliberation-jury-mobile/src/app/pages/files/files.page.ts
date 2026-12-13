import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { IonContent } from '@ionic/angular/standalone';
import { of, switchMap } from 'rxjs';

import { JurySessionApi } from '../../core/api/jury-session.api';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { JuryFile, STATE_COLORS } from '../../core/models/jury-file.model';
import { BackNavigationService } from '../../core/services/back-navigation.service';
import { DrawerService } from '../../core/services/drawer.service';
import { SessionService } from '../../core/services/session.service';
import { IconDirective } from '../../shared/components/icon.directive';
import { SheetComponent } from '../../shared/components/sheet.component';

type Filter = 'all' | JuryFile['kind'];

const THRESHOLD = 45;

/**
 * Files of the current deliberation (user's photo of 8 Dec 2026): the session, a search, filters with
 * their count, the files to decide then the decided ones. A file opens in a sheet that rises from the bottom.
 */
@Component({
  selector: 'app-files',
  imports: [IonContent, IconDirective, SheetComponent, TranslatePipe],
  template: `
    <ion-content>
      <!-- Top: the deliberation and its figures, on the blue band -->
      <header class="top">
        <span class="orb" aria-hidden="true"></span>
        <div class="tb">
          <button class="bk" type="button" [attr.aria-label]="'common.back' | t" (click)="back()"><svg class="i" icon="chev"></svg></button>
          <h1>{{ 'screen.files.title' | t }}</h1>
        </div>
        @if (sessions.current(); as s) {
          <button class="ses" type="button" (click)="drawer.show()" [attr.aria-label]="'home.changeSession' | t">
            <b class="tg">{{ s.tag }}</b>
            <span class="tx"><strong>{{ s.title }}</strong><small>{{ s.academicYear }} · {{ 'sessionStatus.' + s.status | t }}</small></span>
            <svg class="i dn" icon="chev"></svg>
          </button>
        }
        <div class="stats">
          <div><b>{{ countOpen() }}</b><small>{{ 'files.toDecide' | t }}</small></div>
          <div><b>{{ count('borderline') }}</b><small>{{ 'home.filter.borderline' | t }}</small></div>
          <div><b>{{ countDecided() }}</b><small>{{ 'files.decided' | t }}</small></div>
        </div>
      </header>

      <main class="pg">
        <label class="search">
          <svg class="i" icon="search"></svg>
          <input type="search" [placeholder]="'files.search' | t" [value]="query()" (input)="query.set($any($event.target).value)" />
        </label>

        <div class="chips" role="tablist">
          @for (f of filters; track f.key) {
            <button type="button" role="tab" [attr.aria-selected]="active() === f.key" [class.on]="active() === f.key" (click)="active.set(f.key)">
              {{ f.label | t }}<small>{{ count(f.key) }}</small>
            </button>
          }
        </div>

        <h2 class="sl">{{ 'files.toDecide' | t }} · {{ toDecide().length }}</h2>
        <div class="box">
          @for (f of toDecide(); track f.id) {
            <button type="button" class="row" (click)="open(f)">
              <span class="av">{{ initialsOf(f.fullName) }}</span>
              <span class="tx"><strong>{{ f.fullName }}</strong><small>{{ f.studentId }} · {{ 'home.credits' | t: { n: f.annualCredits, total: f.totalCredits } }}</small></span>
              <span class="st" [style.--c]="colors[f.proposal]">{{ 'state.' + f.proposal | t }}</span>
            </button>
          } @empty {
            <p class="empty">{{ 'files.none' | t }}</p>
          }
        </div>

        @if (decided().length > 0) {
          <h2 class="sl">{{ 'files.decided' | t }} · {{ decided().length }}</h2>
          <div class="box">
            @for (f of decided(); track f.id) {
              <button type="button" class="row" (click)="open(f)">
                <span class="av">{{ initialsOf(f.fullName) }}</span>
                <span class="tx"><strong>{{ f.fullName }}</strong><small>{{ f.studentId }} · {{ 'home.credits' | t: { n: f.annualCredits, total: f.totalCredits } }}</small></span>
                <span class="st" [style.--c]="colors[f.proposal]">{{ 'state.' + f.proposal | t }}</span>
              </button>
            }
          </div>
        }
      </main>
    </ion-content>

    <app-sheet [open]="!!picked()" [label]="sheetFile()?.fullName ?? ''" [closeLabel]="'common.close' | t" (closed)="picked.set(null)">
      @if (sheetFile(); as f) {
        <div class="fs">
          <div class="fh">
            <span class="av">{{ initialsOf(f.fullName) }}</span>
            <span class="tx"><strong>{{ f.fullName }}</strong><small>{{ f.studentId }}</small></span>
            <span class="st" [style.--c]="colors[f.proposal]">{{ 'state.' + f.proposal | t }}</span>
          </div>
          <div class="cr">
            <p><b>{{ f.annualCredits }}</b> / {{ f.totalCredits }} {{ 'file.credits' | t }}</p>
            <span class="meter">
              <i [style.width.%]="(f.annualCredits / f.totalCredits) * 100"></i>
              <em [style.left.%]="(threshold / f.totalCredits) * 100"></em>
            </span>
            <small>{{ shortText(f) }}</small>
          </div>
          <dl>
            <div><dt>{{ 'file.proposal' | t }}</dt><dd>{{ 'state.' + f.proposal | t }}</dd></div>
            <div><dt>{{ 'file.case' | t }}</dt><dd>{{ 'home.filter.' + f.kind | t }}</dd></div>
          </dl>
          <button class="cta" type="button" (click)="record()">{{ 'file.record' | t }}</button>
          <button class="ghost" type="button" (click)="picked.set(null)">{{ 'common.close' | t }}</button>
        </div>
      }
    </app-sheet>
  `,
  styleUrl: './files.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FilesPage {
  private readonly api = inject(JurySessionApi);
  private readonly i18n = inject(I18nService);
  private readonly router = inject(Router);
  private readonly history = inject(BackNavigationService);
  readonly sessions = inject(SessionService);
  readonly drawer = inject(DrawerService);
  readonly colors = STATE_COLORS;
  readonly threshold = THRESHOLD;

  private readonly files = toSignal(
    toObservable(computed(() => this.sessions.current()?.id ?? null)).pipe(switchMap((id) => (id === null ? of([]) : this.api.files(id)))),
    { initialValue: [] as JuryFile[] }
  );

  readonly filters: { key: Filter; label: string }[] = [
    { key: 'all', label: 'home.filter.all' },
    { key: 'borderline', label: 'home.filter.borderline' },
    { key: 'conditional', label: 'home.filter.conditional' },
    { key: 'debt', label: 'home.filter.debt' }
  ];
  readonly active = signal<Filter>('all');
  readonly query = signal('');

  private readonly matching = computed(() => {
    const f = this.active();
    const q = this.query().trim().toLowerCase();
    return this.files().filter(
      (x) => (f === 'all' || x.kind === f) && (!q || x.fullName.toLowerCase().includes(q) || x.studentId.toLowerCase().includes(q))
    );
  });
  readonly toDecide = computed(() => this.matching().filter((x) => !x.decided));
  readonly decided = computed(() => this.matching().filter((x) => x.decided));

  readonly picked = signal<JuryFile | null>(null);
  readonly sheetFile = signal<JuryFile | null>(null);
  private readonly sheet = viewChild(SheetComponent);

  constructor() {
    this.sessions.load();
  }

  countOpen(): number {
    return this.files().filter((x) => !x.decided).length;
  }

  countDecided(): number {
    return this.files().filter((x) => x.decided).length;
  }

  count(f: Filter): number {
    return this.files().filter((x) => f === 'all' || x.kind === f).length;
  }

  initialsOf(name: string): string {
    return name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join('');
  }

  open(file: JuryFile): void {
    this.sheetFile.set(file);
    this.picked.set(file);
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

  /** Back to the screen the user came from (Home when the tab was opened directly). */
  back(): void {
    this.history.back();
  }
}
