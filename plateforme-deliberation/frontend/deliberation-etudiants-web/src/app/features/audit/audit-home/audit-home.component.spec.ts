import { Injectable, signal } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, flush, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { AuditApi } from '../../../core/api/audit.api';
import { AuditLogEntry, AuditPage, AuditQuery, AuditSummary } from '../../../core/models/audit.model';
import { MySchool } from '../../../core/models/school.model';
import { SchoolContextService } from '../../../core/services/school-context.service';
import { AuditHomeComponent } from './audit-home.component';

const ENTRIES: AuditLogEntry[] = [
  {
    id: 101,
    date: new Date(Date.now() - 15 * 60_000).toISOString(),
    entity: 'Utilisateur',
    entityId: 4,
    action: 'SECURITY_VIOLATION',
    actor: 'Gaëlle Gestionnaire',
    actorLogin: 'gestionnaire.sji',
    schoolCode: 'SCH1',
    ipAddress: '127.0.0.1',
    reason: 'Access denied: missing permission',
    sensitive: true,
    changes: [],
    before: null,
    after: { operation: 'GET /api/v1/audit', rule: "@access.can('VIEW_AUDIT')" }
  },
  {
    id: 100,
    date: new Date(Date.now() - 2 * 3_600_000).toISOString(),
    entity: 'Role',
    entityId: 2,
    action: 'UPDATE',
    actor: 'Daniel Admin',
    actorLogin: 'admin',
    schoolCode: 'SCH1',
    ipAddress: '127.0.0.1',
    reason: 'Added statistics permission',
    sensitive: false,
    changes: [{ field: 'libelle', before: 'Old Name', after: 'Coordinator' }],
    before: { libelle: 'Old Name', actif: true },
    after: { libelle: 'Coordinator', actif: true }
  }
];

const SUMMARY: AuditSummary = {
  total: 2,
  last7Days: 2,
  sensitiveCount: 1,
  securityViolations: 1,
  activeActors: 2,
  perDay: Array(30).fill(0),
  byAction: [
    { action: 'SECURITY_VIOLATION', count: 1 },
    { action: 'UPDATE', count: 1 }
  ],
  actions: ['SECURITY_VIOLATION', 'UPDATE'],
  entities: ['Role', 'Utilisateur'],
  recentSensitive: [ENTRIES[0]]
};

@Injectable()
class FakeAuditApi extends AuditApi {
  lastQuery: AuditQuery | null = null;
  lastExport: Omit<AuditQuery, 'page' | 'size'> | null = null;
  failSearch = false;

  search(q: AuditQuery): Observable<AuditPage> {
    this.lastQuery = q;
    if (this.failSearch) {
      return throwError(() => new Error('Network error'));
    }
    const text = (q.q ?? '').toLowerCase();
    const matched = ENTRIES.filter((e) => {
      if (q.action && e.action !== q.action) return false;
      if (q.entity && e.entity !== q.entity) return false;
      if (q.school && e.schoolCode !== q.school) return false;
      if (q.sensitive && !e.sensitive) return false;
      return !text || `${e.actor ?? ''} ${e.entity} ${e.action} ${e.reason ?? ''}`.toLowerCase().includes(text);
    });
    const content = matched.slice(q.page * q.size, (q.page + 1) * q.size);
    return of({
      entries: content,
      page: q.page,
      size: q.size,
      totalElements: matched.length,
      totalPages: Math.ceil(matched.length / q.size)
    });
  }

  summary(): Observable<AuditSummary> {
    return of(SUMMARY);
  }

  get(id: number): Observable<AuditLogEntry> {
    return of(ENTRIES.find((e) => e.id === id) ?? ENTRIES[0]);
  }

  exportCsv(filters: Omit<AuditQuery, 'page' | 'size'>): Observable<Blob> {
    this.lastExport = filters;
    return of(new Blob(['ID;Action\n101;SECURITY_VIOLATION\n'], { type: 'text/csv;charset=utf-8' }));
  }
}

describe('AuditHomeComponent', () => {
  let component: AuditHomeComponent;
  let fixture: ComponentFixture<AuditHomeComponent>;
  let api: FakeAuditApi;
  const schools = signal<MySchool[]>([
    { id: 1, code: 'SCH1', label: 'School One', color: 'BLUE', logo: null, active: true },
    { id: 2, code: 'SCH2', label: 'School Two', color: 'GREEN', logo: null, active: true }
  ]);

  beforeEach(async () => {
    localStorage.removeItem('delibero.lang');
    await TestBed.configureTestingModule({
      imports: [AuditHomeComponent],
      providers: [
        provideRouter([]),
        { provide: AuditApi, useClass: FakeAuditApi },
        {
          provide: SchoolContextService,
          useValue: {
            schools: schools.asReadonly(),
            currentSchool: signal(schools()[0]).asReadonly(),
            hasMultiple: signal(true).asReadonly(),
            everySchool: signal(true).asReadonly()
          }
        }
      ]
    }).compileComponents();

    api = TestBed.inject(AuditApi) as FakeAuditApi;
    fixture = TestBed.createComponent(AuditHomeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('loads real audit entries and KPI summary from the backend', () => {
    expect(component.entries().length).toBe(2);
    expect(component.summary()?.total).toBe(2);
    expect(component.summary()?.securityViolations).toBe(1);
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Gaëlle Gestionnaire');
    expect(el.textContent).toContain('Access refused (403)');
  });

  it('filters by action, entity, sensitive toggle and debounced search', fakeAsync(() => {
    component.toggleSensitive();
    expect(api.lastQuery?.sensitive).toBeTrue();
    expect(component.entries().length).toBe(1);
    expect(component.entries()[0].action).toBe('SECURITY_VIOLATION');

    component.toggleSensitive();
    component.setEntity('Role');
    expect(api.lastQuery?.entity).toBe('Role');
    expect(component.entries().length).toBe(1);

    component.setEntity('');
    component.onSearch('Coordinator');
    tick(280);
    expect(api.lastQuery?.q).toBe('Coordinator');

    component.setDateRange({ from: '2026-12-21', to: '2026-12-30' });
    expect(api.lastQuery?.from).toBeTruthy();
    expect(api.lastQuery?.to).toBeTruthy();
    component.clearDates();
    expect(api.lastQuery?.from).toBeUndefined();
    expect(api.lastQuery?.to).toBeUndefined();
    flush();
  }));

  it('opens the detail modal with field diffs and snapshots, and closes on Escape', () => {
    component.inspect(ENTRIES[1]);
    fixture.detectChanges();
    const modal = document.body.querySelector('.dg[role="dialog"]');
    expect(modal).not.toBeNull();
    expect(modal?.textContent).toContain('Old Name');
    expect(modal?.textContent).toContain('Coordinator');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(component.selected()).toBeNull();
  });

  it('exports filtered audit entries as CSV and shows confirmation toast', fakeAsync(() => {
    spyOn(URL, 'createObjectURL').and.returnValue('blob:test');
    spyOn(URL, 'revokeObjectURL');
    component.setAction('SECURITY_VIOLATION');
    component.exportLog();
    expect(api.lastExport?.action).toBe('SECURITY_VIOLATION');
    expect(component.toast()).toContain('CSV');
    flush();
  }));

  it('shows an error banner when loading fails and recovers on retry', () => {
    api.failSearch = true;
    component.reload();
    expect(component.loadFailed()).toBeTrue();

    api.failSearch = false;
    component.reload();
    expect(component.loadFailed()).toBeFalse();
    expect(component.entries().length).toBe(2);
  });
});
