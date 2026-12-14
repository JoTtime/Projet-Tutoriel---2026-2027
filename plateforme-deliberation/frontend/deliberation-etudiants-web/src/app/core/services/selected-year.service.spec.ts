import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { AcademicYear } from '../models/academic-year.model';
import { SelectedYearService } from './selected-year.service';

const year = (id: number, label: string, status: AcademicYear['status']): AcademicYear => ({
  id,
  label,
  start: `${label.slice(0, 4)}-10-01`,
  end: `${label.slice(5)}-07-31`,
  status,
  semesters: []
});

describe('SelectedYearService', () => {
  let service: SelectedYearService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.removeItem('delibero.year');
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(SelectedYearService);
    http = TestBed.inject(HttpTestingController);
    // The most recent first, as the backend lists them.
    service.setYears([year(6, '2026-2027', 'PLANIFIEE'), year(5, '2025-2026', 'OUVERTE'), year(4, '2024-2025', 'CLOTUREE')]);
  });

  afterEach(() => localStorage.removeItem('delibero.year'));

  it('shows the open year by default', () => {
    expect(service.selected()?.label).toBe('2025-2026');
    expect(service.older()?.label).toBe('2024-2025');
    expect(service.newer()?.label).toBe('2026-2027');
  });

  it('follows the chosen year and remembers it in this browser', () => {
    service.select(4);
    expect(service.selected()?.label).toBe('2024-2025');
    expect(service.older()).toBeNull();
    expect(localStorage.getItem('delibero.year')).toBe('4');
  });

  it('reads what a year holds once, for every screen that shows it', () => {
    let first: unknown;
    let second: unknown;
    service.contentOf(5).subscribe((c) => (first = c));
    http
      .expectOne('/api/v1/academic-years/5/content')
      .flush({ inscriptions: 700, classes: 37, enseignements: 712, notes: 40223, deliberations: {}, redoublants: 103, parEcole: { SJI: 431, SJM: 269 }, parNiveau: { '1': 169 } });
    service.contentOf(5).subscribe((c) => (second = c));
    http.expectNone('/api/v1/academic-years/5/content');
    expect((first as { bySchool: Record<string, number> }).bySchool['SJI']).toBe(431);
    expect(second).toBe(first);
  });
});
