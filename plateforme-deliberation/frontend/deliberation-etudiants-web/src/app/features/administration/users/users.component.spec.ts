import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { UsersComponent } from './users.component';

describe('UsersComponent', () => {
  let component: UsersComponent;
  let fixture: ComponentFixture<UsersComponent>;

  beforeEach(async () => {
    localStorage.removeItem('delibero.lang');
    await TestBed.configureTestingModule({
      imports: [UsersComponent],
      providers: [provideRouter([])]
    }).compileComponents();
  });

  function load(): void {
    fixture = TestBed.createComponent(UsersComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    tick(500);
    fixture.detectChanges();
  }

  it('loads the accounts of the mock and counts them', fakeAsync(() => {
    load();
    expect(component.stats().total).toBe(8);
    expect(component.stats().active).toBe(7);
    expect(component.stats().deactivated).toBe(1);
    expect(component.stats().neverSignedIn).toBe(2);
    expect(component.stats().jury).toBe(4);
  }));

  it('filters by name or e-mail, role and status', fakeAsync(() => {
    load();
    component.query.set('s.fotso@');
    expect(component.filtered().map((u) => u.lastName)).toEqual(['Fotso']);

    component.query.set('');
    component.roleFilter.set('JURY');
    expect(component.filtered().length).toBe(3);

    component.roleFilter.set('');
    component.statusFilter.set('deactivated');
    expect(component.filtered().map((u) => u.email)).toEqual(['a.bello@saintjean.cm']);
  }));

  it('shows Web for office roles, Mobile for the jury and both for mixed roles (D10)', fakeAsync(() => {
    load();
    const access = (email: string): string => component.accessKey(component.users().find((u) => u.email === email)!);
    expect(access('d.essomba@saintjean.cm')).toBe('users.access.web');
    expect(access('p.nkoulou@saintjean.cm')).toBe('users.access.mobile');
    expect(access('m.owona@saintjean.cm')).toBe('users.access.both');
  }));

  it('asks for an e-mail address and refuses one already used', fakeAsync(() => {
    load();
    component.openDialog();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('input[type="email"]')).not.toBeNull();
    component.form.patchValue({ firstName: 'Jean', lastName: 'Fotso', email: 'S.Fotso@saintjean.cm' });
    component.save();
    tick(300);
    expect(component.formError()).toContain('already used');
    component.form.patchValue({ email: 'j.fotso@saintjean.cm', roles: ['JURY', 'PRESIDENT'] });
    component.save();
    tick(300);
    expect(component.dialogOpen()).toBeFalse();
    expect(component.users()[0].roles).toEqual(['JURY', 'PRESIDENT']);
    tick(3500);
  }));

  it('imports the ready rows of an Excel file', fakeAsync(() => {
    load();
    component.openImport();
    const file = new File(['x'], 'users.xlsx');
    component.onFile({ target: { files: [file], value: '' } } as unknown as Event);
    tick(700);
    expect(component.readyRows()).toBe(3);
    expect(component.errorRows()).toBe(3);
    component.confirmImport();
    tick(700);
    expect(component.stats().total).toBe(11);
    tick(3500);
  }));
});
