import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRouteSnapshot, NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';

import { DashboardApi } from '../../core/api/dashboard.api';
import { I18nService, Lang } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { AuthService } from '../../core/services/auth.service';
import { ThemeChoice, ThemeService } from '../../core/services/theme.service';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { NotificationBellComponent } from '../../shared/components/notification-bell/notification-bell.component';
import { glassFilter } from '../../shared/utils/liquid-glass';
import { NAV_BOTTOM, NAV_ITEMS, NavItem } from '../nav-items';

/** Route data that replaces the current session in the header (e.g. the Administration workspace). */
export interface WorkspaceData {
  tag: string;
  /** Translation key. */
  label: string;
}

@Component({
  selector: 'app-main-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconComponent, NotificationBellComponent, TranslatePipe],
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

  readonly items: NavItem[] = NAV_ITEMS.filter((item) => this.auth.hasAnyRole(item.roles));
  readonly bottomItems: NavItem[] = NAV_BOTTOM.filter((item) => this.auth.hasAnyRole(item.roles));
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
  readonly fullName = computed(() => (this.auth.identityVersion(), this.auth.getFullName()));
  readonly email = computed(() => (this.auth.identityVersion(), this.auth.getEmail()));
  readonly roleKey = this.auth.getRoleKey();
  readonly initials = computed(() => (this.auth.identityVersion(), this.auth.getInitials()));
  /** The Administrator and the Auditor do not work inside one deliberation: their own workspace is shown. */
  readonly roleSpace: WorkspaceData | null = (
    { ADMIN: { tag: 'ADM', label: 'nav.administration' }, AUDITEUR: { tag: 'AUD', label: 'nav.audit' } } as Partial<Record<string, WorkspaceData>>
  )[this.auth.getMainRole()] ?? null;

  readonly session = toSignal(inject(DashboardApi).getCurrentSession());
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
    this.theme.applyBrandFromEmail(this.auth.getEmail());
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => this.moveIndicator());
    afterNextRender(() => {
      const el = this.topBar()?.nativeElement;
      if (!el || !/Chrome|Chromium|Edg\//.test(navigator.userAgent)) {
        return;
      }
      const update = () => {
        const { width, height } = el.getBoundingClientRect();
        const id = width > 0 && height > 0 ? glassFilter(width, height, 24, { bezel: 26, scale: 64 }) : null;
        if (id) {
          this.glass.set(`url(#${id}) saturate(180%) brightness(1.05)`);
        }
      };
      const observer = new ResizeObserver(update);
      observer.observe(el);
      destroyRef.onDestroy(() => observer.disconnect());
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
    nav.querySelectorAll('a.here').forEach((a) => a.classList.remove('here'));
    active?.classList.add('here');
    nav.style.setProperty('--ind-o', active ? '1' : '0');
    if (active) {
      nav.style.setProperty('--ind-y', `${active.offsetTop}px`);
    }
  }

  toggleUserMenu(): void {
    this.helpOpen.set(false);
    this.userMenuOpen.update((o) => !o);
  }

  toggleHelp(): void {
    this.userMenuOpen.set(false);
    this.helpOpen.update((o) => !o);
  }

  closeMenus(): void {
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
    this.auth.logout();
    void this.router.navigateByUrl('/login');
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
