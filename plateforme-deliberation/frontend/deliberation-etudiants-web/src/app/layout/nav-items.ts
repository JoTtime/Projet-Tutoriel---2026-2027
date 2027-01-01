import { ACCESS } from '../core/config/access.config';
import { Permission } from '../core/models/permission.model';

export interface NavItem {
  /** Translation key of the label. */
  label: string;
  path: string;
  icon: string;
  /** One of these permissions is needed; nothing here means that everybody sees the entry. */
  permissions?: Permission[];
  /** Exact match for the active state (the dashboard is the root path). */
  exact?: boolean;
  /** Translation key of the sidebar section the item belongs to. */
  section?: string;
}

/** Sidebar of the shell, stacked in three groups (user's photo of 8 Dec 2026): Workspace, Administration, Follow-up.
 * Each entry follows a permission: a person sees what his or her roles allow, whatever their names (PB-63). */
export const NAV_ITEMS: NavItem[] = [
  { label: 'nav.dashboard', path: '/', icon: 'grid', exact: true, section: 'nav.sec.work' },
  { label: 'nav.academic', path: '/academic', icon: 'cap', permissions: ACCESS.academic, exact: true, section: 'nav.sec.work' },
  { label: 'nav.import', path: '/academic/grade-import', icon: 'up', permissions: ACCESS.import, section: 'nav.sec.work' },
  { label: 'nav.resits', path: '/resits', icon: 'undo', permissions: ACCESS.resits, section: 'nav.sec.work' },
  { label: 'nav.schools', path: '/administration/schools', icon: 'building', permissions: ACCESS.schools, section: 'nav.sec.admin' },
  { label: 'nav.users', path: '/administration/users', icon: 'users', permissions: ACCESS.users, section: 'nav.sec.admin' },
  { label: 'nav.roles', path: '/administration/roles', icon: 'key', permissions: ACCESS.roles, section: 'nav.sec.admin' },
  { label: 'nav.years', path: '/administration/academic-years', icon: 'clock', permissions: ACCESS.referenceData, section: 'nav.sec.admin' },
  { label: 'nav.programmes', path: '/administration/programmes', icon: 'layers', permissions: ACCESS.referenceData, section: 'nav.sec.admin' },
  { label: 'nav.rules', path: '/administration/passing-rules', icon: 'sliders', permissions: ACCESS.rules, section: 'nav.sec.admin' },
  { label: 'nav.deliberations', path: '/deliberation', icon: 'gavel', permissions: ACCESS.deliberation, section: 'nav.sec.control' },
  { label: 'nav.reports', path: '/reports', icon: 'file', permissions: ACCESS.reports, section: 'nav.sec.control' },
  { label: 'nav.audit', path: '/audit', icon: 'hist', permissions: ACCESS.audit, section: 'nav.sec.control' }
];

/** Bottom of the sidebar. */
export const NAV_BOTTOM: NavItem[] = [
  { label: 'nav.settings', path: '/settings', icon: 'cog', exact: true }
];
