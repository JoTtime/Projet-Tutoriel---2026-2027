import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DashboardComponent } from './dashboard.component';

describe('DashboardComponent', () => {
  beforeEach(async () => {
    localStorage.removeItem('delibero.lang');
    await TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [provideRouter([])]
    }).compileComponents();
  });

  /** The mock answers after a short delay, so the component is created inside fakeAsync. */
  function load() {
    const fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
    tick(500);
    fixture.detectChanges();
    return fixture;
  }

  it('shows the current deliberation of the mock', fakeAsync(() => {
    const component = load().componentInstance;
    expect(component.data()?.totalStudents).toBe(214);
    expect(component.currentStep()).toBe(4);
    expect(component.histogramStudents()).toBe(202);
  }));

  it('uses the decision states and colours of Table 9 for the proposed outcomes', fakeAsync(() => {
    const fixture = load();
    const component = fixture.componentInstance;
    const states = component.outcomes().map((o) => o.state);
    expect(states).toEqual(['ADMIS', 'A_DELIBERER', 'AJOURNE', 'BLOQUE_POUR_DETTE']);
    expect(component.outcomes()[0].info.color).toBe('var(--state-admis)');
    expect(fixture.nativeElement.textContent).toContain('BLOQUE POUR DETTE');
    expect(fixture.nativeElement.textContent).toContain('Blocked for debt');
  }));

  it('links the banner to the borderline cases', fakeAsync(() => {
    const fixture = load();
    const link: HTMLAnchorElement = fixture.nativeElement.querySelector('.ban a');
    expect(link.getAttribute('href')).toBe('/deliberation/borderline-cases');
  }));
});
