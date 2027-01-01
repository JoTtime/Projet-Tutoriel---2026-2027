import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRouteSnapshot, NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';

import { ProfileApi } from '../../core/api/profile.api';
import { fold } from '../../core/i18n/fold';
import { I18nService, Lang } from '../../core/i18n/i18n.service';
import { ACCESS } from '../../core/config/access.config';
import { RoleNamePipe, roleName } from '../../core/i18n/role-name.pipe';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { DeliberationSession } from '../../core/models/deliberation.model';
import { AuthService } from '../../core/services/auth.service';
import { CurrentSessionService } from '../../core/services/current-session.service';
import { SchoolContextService } from '../../core/services/school-context.service';
import { SelectedYearService } from '../../core/services/selected-year.service';
import { ThemeChoice, ThemeService } from '../../core/services/theme.service';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { NotificationBellComponent } from '../../shared/components/notification-bell/notification-bell.component';
import { glassFilter, onSizeChange } from '../../shared/utils/liquid-glass';
import { NAV_BOTTOM, NAV_ITEMS, NavItem } from '../nav-items';

/** Route data that replaces the current session in the header (e.g. the Administration workspace). */
export interface WorkspaceData {
  tag: string;
  /** Translation key. */
  label: string;
}

@Component({
  selector: 'app-main-layout',
  imports: [NgTemplateOutlet, RouterOutlet, RouterLink, RouterLinkActive, IconComponent, NotificationBellComponent, TranslatePipe, RoleNamePipe],
  templateUrl: './main-layout.component.html',
  styleUrl: './main-layout.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'closeMenus()',
    '[class.narrow]': 'collapsed()'
  }
})
export class MainLayoutComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly host = inject(ElementRef<HTMLElement>);
  readonly theme = inject(ThemeService);
  readonly i18n = inject(I18nService);
  readonly schoolContext = inject(SchoolContextService);
  readonly currentSession = inject(CurrentSessionService);

  readonly items: NavItem[] = NAV_ITEMS.filter((item) => !item.permissions || this.auth.can(item.permissions));
  readonly bottomItems: NavItem[] = NAV_BOTTOM.filter((item) => !item.permissions || this.auth.can(item.permissions));
  /** Sidebar entries grouped by section, in the order of NAV_ITEMS. */
  readonly groups = this.items.reduce<{ section: string; items: NavItem[] }[]>((acc, item) => {
    const section = item.section ?? 'nav.sec.work';
    const group = acc.find((g) => g.section === section);
    if (group) {
      group.items.push(item);
    } else {
      acc.push({ section, items: [item] });
    }
    return acc;
  }, []);
  /** Wide sidebar with labels, or a column of icons. Remembered per browser. */
  readonly collapsed = signal(readCollapsed());
  private readonly side = viewChild<ElementRef<HTMLElement>>('side');
  private readonly topBar = viewChild<ElementRef<HTMLElement>>('topBar');
  /** backdrop-filter of the top bar: liquid glass (refraction at the edges) in Chromium, frosted glass elsewhere. */
  readonly glass = signal('blur(18px) saturate(160%)');
  /** backdrop-filter of the sidebar: the same liquid glass, sized to the sidebar (open or folded). */
  readonly sideGlass = signal('blur(18px) saturate(160%)');
  readonly fullName = computed(() => (this.auth.identityVersion(), this.auth.getFullName()));
  readonly email = computed(() => (this.auth.identityVersion(), this.auth.getEmail()));
  readonly roleLabel = this.auth.getRoleLabel();
  readonly canManageYears = this.auth.can(ACCESS.referenceData);
  readonly initials = computed(() => (this.auth.identityVersion(), this.auth.getInitials()));
  /** Only the academic work happens inside one deliberation: the others see their own workspace. */
  readonly roleSpace = this.findRoleSpace();

  readonly activeSchool = this.schoolContext.currentSchool;
  readonly schoolMenuOpen = signal(false);
  readonly sessionMenuOpen = signal(false);
  readonly sessionQuery = signal('');
  readonly activeDeliberation = this.currentSession.selected;
  readonly schoolSessions = this.currentSession.sessions;
  /** Sessions shown in the top-bar picker: last 5 recent when search is empty, all matches when typing. */
  readonly filteredSessions = computed(() => {
    const q = fold(this.sessionQuery());
    if (!q) {
      return this.currentSession.recentSessions();
    }
    return this.schoolSessions().filter((s) =>
      fold(`${s.classLabel ?? ''} ${s.programmeLabel} ${s.cycleLabel} ${s.specialisationLabel ?? ''} level ${s.level} niveau ${s.level}`).includes(q)
    );
  });
  readonly sessionSearchInput = viewChild<ElementRef<HTMLInputElement>>('sessionSearchInput');
  private readonly yearContext = inject(SelectedYearService);
  /** The academic year shown everywhere, chosen in the header (the open year by default). */
  readonly selectedYear = this.yearContext.selected;
  readonly yearList = computed(() => this.yearContext.years() ?? []);
  readonly yearLabel = computed(() => {
    const y = this.selectedYear();
    return y ? y.label : this.yearContext.years() === null ? '' : this.i18n.t('shell.year.none');
  });
  readonly yearMenuOpen = signal(false);
  readonly workspace = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      startWith(null),
      map(() => this.findWorkspace(this.router.routerState.snapshot.root))
    ),
    { initialValue: null }
  );

  readonly userMenuOpen = signal(false);
  readonly helpOpen = signal(false);
  readonly themes: { value: ThemeChoice; label: string; icon: string }[] = [
    { value: 'light', label: 'shell.themeLight', icon: 'sun' },
    { value: 'dark', label: 'shell.themeDark', icon: 'moon' },
    { value: 'system', label: 'shell.themeSystem', icon: 'monitor' }
  ];
  /** Language names are written in their own language. */
  readonly languages: { value: Lang; label: string }[] = [
    { value: 'en', label: 'English' },
    { value: 'fr', label: 'Français' }
  ];

  constructor() {
    this.yearContext.load();
    this.schoolContext.load();
    const destroyRef = inject(DestroyRef);

    // The name can be changed elsewhere (the mobile app, an administrator): the server's copy wins, read at start
    // and each time the tab comes back to the front (at most every 15 s).
    const profiles = inject(ProfileApi);
    let synced = 0;
    const syncIdentity = () => {
      if (!this.auth.hasStoredSession() || Date.now() - synced < 15_000) {
        return;
      }
      synced = Date.now();
      profiles.me().subscribe({
        next: (p) => this.auth.updateIdentity(p.email, `${p.firstName} ${p.lastName}`.trim()),
        error: () => undefined
      });
    };
    syncIdentity();
    const onVisible = () => document.visibilityState === 'visible' && syncIdentity();
    document.addEventListener('visibilitychange', onVisible);
    destroyRef.onDestroy(() => document.removeEventListener('visibilitychange', onVisible));
    afterNextRender(() => {
      this.moveIndicator();
      const nav = this.side()?.nativeElement;
      if (!nav) {
        return;
      }
      // The highlight follows the active entry: routerLinkActive marks it after the navigation, and the entries
      // only get their final place once the menu is laid out (fonts, folding). Re-placed at most once per frame.
      let frame = 0;
      const schedule = () => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => this.moveIndicator());
      };
      const marks = new MutationObserver(schedule);
      marks.observe(nav, { subtree: true, attributes: true, attributeFilter: ['class'] });
      const sizes = new ResizeObserver(schedule);
      sizes.observe(nav);
      void document.fonts?.ready.then(schedule);
      destroyRef.onDestroy(() => {
        cancelAnimationFrame(frame);
        marks.disconnect();
        sizes.disconnect();
      });
    });
    afterNextRender(() => {
      const el = this.topBar()?.nativeElement;
      if (!el || !/Chrome|Chromium|Edg\//.test(navigator.userAgent)) {
        return;
      }
      const update = () => {
        const { width, height } = el.getBoundingClientRect();
        const id = width > 0 && height > 0 ? glassFilter(width, height, 24, { bezel: 12, scale: 22 }) : null;
        if (id) {
          this.glass.set(`url(#${id}) saturate(180%) brightness(1.05)`);
        }
      };
      // While the window is being resized, the last filter stays: the map is drawn once the size settles.
      destroyRef.onDestroy(onSizeChange(el, update, 160));
    });
    afterNextRender(() => {
      const el = this.side()?.nativeElement;
      if (!el || !/Chrome|Chromium|Edg\//.test(navigator.userAgent)) {
        return;
      }
      // The map is drawn for the final size only: while the sidebar folds or opens, the last filter stays.
      const update = () => {
        const { width, height } = el.getBoundingClientRect();
        const id = width > 0 && height > 0 ? glassFilter(width, height, 24, { bezel: 22, scale: 48 }) : null;
        if (id) {
          this.sideGlass.set(`url(#${id}) saturate(180%) brightness(1.05)`);
        }
      };
      destroyRef.onDestroy(onSizeChange(el, update, 160));
    });
    const sub = this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() =>
      requestAnimationFrame(() => this.moveIndicator())
    );
    destroyRef.onDestroy(() => sub.unsubscribe());
  }

  toggleSidebar(): void {
    this.collapsed.update((c) => !c);
    try {
      localStorage.setItem(SIDEBAR_KEY, this.collapsed() ? '1' : '0');
    } catch {
      /* storage unavailable */
    }
  }

  /** The highlight slides to the active entry instead of jumping. */
  private moveIndicator(): void {
    const nav = this.side()?.nativeElement;
    if (!nav) {
      return;
    }
    // Several entries can match (/academic and /academic/grade-import): keep the most precise one.
    const matches = [...nav.querySelectorAll<HTMLElement>('a.on')];
    const active = matches.sort((a, b) => (b.getAttribute('href') ?? '').length - (a.getAttribute('href') ?? '').length)[0];
    // Only touch the classes when they change: the menu watches them to re-place the highlight.
    nav.querySelectorAll('a.here').forEach((a) => a !== active && a.classList.remove('here'));
    if (active && !active.classList.contains('here')) {
      active.classList.add('here');
    }
    // An entry not laid out yet (offsetParent null) has no position: keep the highlight hidden until it has one.
    const placed = !!active && active.offsetParent !== null;
    nav.style.setProperty('--ind-o', placed ? '1' : '0');
    if (placed) {
      nav.style.setProperty('--ind-y', `${active.offsetTop}px`);
    }
  }

  toggleYearMenu(): void {
    const open = !this.yearMenuOpen();
    this.closeMenus();
    this.yearMenuOpen.set(open);
  }

  chooseYear(id: number): void {
    this.yearContext.select(id);
    this.closeMenus();
  }

  toggleSchoolMenu(): void {
    const open = !this.schoolMenuOpen();
    this.closeMenus();
    this.schoolMenuOpen.set(open);
  }

  chooseSchool(id: number): void {
    this.schoolContext.select(id);
    this.closeMenus();
  }

  toggleSessionMenu(): void {
    if (this.schoolSessions().length <= 1) {
      return;
    }
    const open = !this.sessionMenuOpen();
    this.closeMenus();
    this.sessionMenuOpen.set(open);
    if (open) {
      setTimeout(() => this.sessionSearchInput()?.nativeElement.focus());
    }
  }

  chooseSession(id: number): void {
    this.currentSession.select(id);
    this.closeMenus();
  }

  sessionTag(s: DeliberationSession): string {
    return this.currentSession.tagOf(s);
  }

  sessionTitle(s: DeliberationSession): string {
    const levelLabel = this.i18n.t('delib.level', { n: s.level });
    return s.classLabel ? `${s.classLabel} · ${levelLabel}` : `${s.programmeLabel}, ${levelLabel}`;
  }

  toggleUserMenu(): void {
    const open = !this.userMenuOpen();
    this.closeMenus();
    this.userMenuOpen.set(open);
  }

  toggleHelp(): void {
    const open = !this.helpOpen();
    this.closeMenus();
    this.helpOpen.set(open);
  }

  closeMenus(): void {
    this.yearMenuOpen.set(false);
    this.schoolMenuOpen.set(false);
    this.sessionMenuOpen.set(false);
    this.sessionQuery.set('');
    this.userMenuOpen.set(false);
    this.helpOpen.set(false);
  }

  onDocumentClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (!target.closest?.('.menu-anchor')) {
      this.closeMenus();
    }
  }

  logout(): void {
    this.schoolContext.clear();
    this.currentSession.clear();
    this.auth.logout();
    void this.router.navigateByUrl('/login');
  }

  private findRoleSpace(): WorkspaceData | null {
    switch (this.auth.getHome()) {
      case 'administration':
        return { tag: 'ADM', label: 'nav.administration' };
      case 'audit':
        return { tag: 'AUD', label: 'nav.audit' };
      case 'academic':
        return null;
      default: {
        // a role without a dashboard of its own: its name (a label that is not a key is shown as it is)
        const name = roleName(this.i18n, this.roleLabel);
        return { tag: name.slice(0, 3).toUpperCase(), label: name };
      }
    }
  }

  private findWorkspace(route: ActivatedRouteSnapshot): WorkspaceData | null {
    let found: WorkspaceData | null = null;
    for (let r: ActivatedRouteSnapshot | null = route; r; r = r.firstChild) {
      found = (r.data['workspace'] as WorkspaceData | undefined) ?? found;
    }
    return found;
  }
}

const SIDEBAR_KEY = 'delibero.sidebar.collapsed';

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_KEY) === '1';
  } catch {
    return false;
  }
}
