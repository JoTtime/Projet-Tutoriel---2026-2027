import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';

import { SessionService } from '../../core/services/session.service';
import { TokenStorageService } from '../../core/services/token-storage.service';
import { ParametersPage } from './parameters.page';

describe('ParametersPage (UC-28, D11)', () => {
  beforeEach(async () => {
    localStorage.removeItem('delibero.lang');
    new TokenStorageService().save('t', 'p.nkoulou@saintjean.cm', ['PRESIDENT'], 'Pauline Nkoulou');
    await TestBed.configureTestingModule({
      imports: [ParametersPage],
      providers: [provideIonicAngular(), provideRouter([])]
    }).compileComponents();
  });

  afterEach(() => sessionStorage.clear());

  function render() {
    const fixture = TestBed.createComponent(ParametersPage);
    fixture.detectChanges();
    tick(300);
    fixture.detectChanges();
    return fixture;
  }

  it('keeps the parameters read only during the jury session', fakeAsync(() => {
    const fixture = render();
    const el: HTMLElement = fixture.nativeElement;
    expect(fixture.componentInstance.editable()).toBeFalse();
    expect(fixture.componentInstance.form.disabled).toBeTrue();
    expect(el.querySelector('.lockb')?.textContent).toContain('9 decisions');
    expect(el.querySelector('.cta')).toBeNull();
    fixture.destroy();
  }));

  it('saves a new version before the jury session and archives the previous one', fakeAsync(() => {
    TestBed.inject(SessionService).select(103);
    const fixture = render();
    const page = fixture.componentInstance;
    expect(page.editable()).toBeTrue();
    page.form.patchValue({ passMark: 10.5 });
    page.save();
    expect(page.error()).toContain('reason');
    page.form.patchValue({ reason: 'Pass mark agreed by the jury' });
    page.save();
    tick(800);
    expect(page.data()?.current.version).toBe(2);
    expect(page.data()?.current.parameters.passMark).toBe(10.5);
    expect(page.data()?.history.map((v) => v.version)).toEqual([1]);
    tick(3500);
    fixture.destroy();
  }));
});
