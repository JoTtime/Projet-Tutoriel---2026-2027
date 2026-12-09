import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';

import { Role } from '../../core/models/role.model';
import { TokenStorageService } from '../../core/services/token-storage.service';
import { HomePage } from './home.page';

function configure(email: string, role: Role, name: string): Promise<unknown> {
  localStorage.removeItem('delibero.lang');
  new TokenStorageService().save('t', email, [role], name);
  return TestBed.configureTestingModule({
    imports: [HomePage],
    providers: [provideIonicAngular(), provideRouter([])]
  }).compileComponents();
}

function render() {
  const fixture = TestBed.createComponent(HomePage);
  fixture.componentInstance.sessions.load();
  tick(200);
  fixture.detectChanges();
  // then the files of the current session
  tick(200);
  fixture.detectChanges();
  return fixture;
}

describe('HomePage of the Jury Chair', () => {
  beforeEach(() => configure('p.nkoulou@saintjean.cm', 'PRESIDENT', 'Pauline Nkoulou'));
  afterEach(() => sessionStorage.clear());

  it('greets the chair and shows the parameters with their lock state (D11)', fakeAsync(() => {
    const fixture = render();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('h1')?.textContent).toContain('Professor Nkoulou');
    expect(el.querySelector('.row.final')).not.toBeNull();
    // N1 has 9 decisions recorded: the jury session has started, the parameters are locked.
    expect(el.querySelector('.delib .tg')?.textContent?.trim()).toBe('N1');
    expect(el.querySelector('.row.prm .lk')?.textContent).toContain('Locked');
    fixture.componentInstance.sessions.select(103);
    fixture.detectChanges();
    expect(el.querySelector('.row.prm .lk')?.textContent).toContain('Open');
    fixture.destroy();
  }));
});

describe('HomePage of a Jury Member', () => {
  beforeEach(() => configure('s.fotso@saintjean.cm', 'JURY', 'Samuel Fotso'));
  afterEach(() => sessionStorage.clear());

  it('shows the shortcuts and the files to decide, without the chair-only actions (D10)', fakeAsync(() => {
    const fixture = render();
    const el: HTMLElement = fixture.nativeElement;
    // Quick actions in the deliberation card, then the next two files to decide
    expect(el.querySelectorAll('.qa a').length).toBe(4);
    expect(el.querySelectorAll('.fc .file').length).toBe(2);
    expect(el.querySelector('.row.final')).toBeNull();
    expect(el.querySelector('.row.prm')).toBeNull();
    fixture.destroy();
  }));
});
