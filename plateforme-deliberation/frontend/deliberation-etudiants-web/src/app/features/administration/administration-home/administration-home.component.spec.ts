import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Permission } from '../../../core/models/permission.model';
import { AuthService } from '../../../core/services/auth.service';
import { AdministrationHomeComponent } from './administration-home.component';

describe('AdministrationHomeComponent', () => {
  function linksWith(...held: Permission[]): (string | null)[] {
    TestBed.configureTestingModule({
      imports: [AdministrationHomeComponent],
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        { provide: AuthService, useValue: { can: (asked: Permission[]) => asked.some((p) => held.includes(p)) } }
      ]
    });
    const fixture = TestBed.createComponent(AdministrationHomeComponent);
    fixture.detectChanges();
    return [...(fixture.nativeElement as HTMLElement).querySelectorAll('li a')].map((a) => a.getAttribute('href'));
  }

  it('links to every page of the area for the administrator', () => {
    expect(linksWith('MANAGE_USERS', 'MANAGE_ROLES', 'MANAGE_REFERENCE_DATA', 'MANAGE_RULES').length).toBe(6);
  });

  it('links only to the pages that the person may open', () => {
    expect(linksWith('MANAGE_ROLES')).toEqual(['/roles']);
  });
});
