import { ACCESS } from '../core/config/access.config';
import { Role, WEB_ROLES } from '../core/models/role.model';

export interface NavItem {
  /** Translation key of the label. */
  label: string;
  path: string;
  icon: string;
  roles: Role[];
  /** Exact match for the active state (the dashboard is the root path). */
  exact?: boolean;
  /** Translation key of the sidebar section the item belongs to. */
  section?: string;
}

/** Sidebar of the shell, stacked in three groups (user's photo of 8 Dec 2026): Workspace, Administration, Follow-up.
 * The academic work (marks, import, resits) is the Academic Officer's. */
export const NAV_ITEMS: NavItem[] = [
  { label: 'nav.dashboard', path: '/', icon: 'grid', roles: WEB_ROLES, exact: true, section: 'nav.sec.work' },
  { label: 'nav.academic', path: '/academic', icon: 'cap', roles: ['GESTIONNAIRE'], exact: true, section: 'nav.sec.work' },
  { label: 'nav.import', path: '/academic/grade-import', icon: 'up', roles: ['GESTIONNAIRE'], section: 'nav.sec.work' },
  { label: 'nav.resits', path: '/resits', icon: 'undo', roles: ['GESTIONNAIRE'], section: 'nav.sec.work' },
  { label: 'nav.users', path: '/administration/users', icon: 'users', roles: ACCESS.administration, section: 'nav.sec.admin' },
  { label: 'nav.years', path: '/administration/academic-years', icon: 'clock', roles: ACCESS.administration, section: 'nav.sec.admin' },
  { label: 'nav.programmes', path: '/administration/programmes', icon: 'layers', roles: ACCESS.administration, section: 'nav.sec.admin' },
  { label: 'nav.rules', path: '/administration/passing-rules', icon: 'sliders', roles: ACCESS.administration, section: 'nav.sec.admin' },
  { label: 'nav.deliberations', path: '/deliberation', icon: 'gavel', roles: ACCESS.deliberation, section: 'nav.sec.control' },
  { label: 'nav.reports', path: '/reports', icon: 'file', roles: ACCESS.reports, section: 'nav.sec.control' },
  { label: 'nav.audit', path: '/audit', icon: 'hist', roles: ACCESS.audit, section: 'nav.sec.control' }
];

/** Bottom of the sidebar. */
export const NAV_BOTTOM: NavItem[] = [
  { label: 'nav.settings', path: '/settings', icon: 'cog', roles: WEB_ROLES, exact: true }
];
