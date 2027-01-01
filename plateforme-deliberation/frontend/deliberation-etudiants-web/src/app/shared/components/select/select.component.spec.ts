import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';

import { SelectComponent, SelectOption } from './select.component';

const OPTIONS: SelectOption[] = [
  { value: 'GESTIONNAIRE', label: 'Academic Officer', badge: 'Web', hint: 'Imports marks' },
  { value: 'JURY', label: 'Jury Member', badge: 'Mobile', badgeTone: 'amber' },
  { value: 'AUDITEUR', label: 'Auditor', badge: 'Web' }
];

@Component({
  imports: [ReactiveFormsModule, SelectComponent],
  template: `<div (keydown.escape)="escaped = true">
    <app-select
      inputId="r"
      [formControl]="control"
      [options]="options"
      [searchable]="searchable()"
      [recentKey]="recentKey()"
      [defaultLimit]="defaultLimit()"
      placeholder="Choose a role"
    />
  </div>`
})
class HostComponent {
  control = new FormControl<string>('', { nonNullable: true });
  options = OPTIONS;
  readonly searchable = signal(false);
  readonly recentKey = signal<string | null>(null);
  readonly defaultLimit = signal<number>(0);
  escaped = false;
}

describe('SelectComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  const trigger = (): HTMLButtonElement => fixture.nativeElement.querySelector('button.trg');
  const items = (): HTMLElement[] => Array.from(document.querySelectorAll('ul.pnl li[role="option"]'));
  const key = (k: string): void => {
    trigger().dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    fixture.detectChanges();
  };

  beforeEach(() => {
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('shows the placeholder, then the chosen label and badge', () => {
    expect(trigger().textContent).toContain('Choose a role');
    host.control.setValue('JURY');
    fixture.detectChanges();
    expect(trigger().textContent).toContain('Jury Member');
    expect(trigger().textContent).toContain('Mobile');
  });

  it('opens a list of options and chooses one with a click', () => {
    trigger().click();
    fixture.detectChanges();
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    expect(items().length).toBe(3);
    items()[1].click();
    fixture.detectChanges();
    expect(host.control.value).toBe('JURY');
    expect(items().length).toBe(0);   // closed
    expect(host.control.touched).toBeTrue();
  });

  it('works with the keyboard: arrows move, Enter chooses', () => {
    key('ArrowDown');                   // opens on the first option
    expect(items().length).toBe(3);
    key('ArrowDown');
    key('Enter');
    expect(host.control.value).toBe('JURY');
    expect(items().length).toBe(0);
  });

  it('jumps to an option by its first letter', () => {
    key('j');
    expect(host.control.value).toBe('JURY');
  });

  it('closes on Escape without letting the key reach a dialog around it', () => {
    trigger().click();
    fixture.detectChanges();
    key('Escape');
    expect(items().length).toBe(0);
    expect(host.escaped).toBeFalse();
  });

  it('marks the chosen option for screen readers', () => {
    host.control.setValue('AUDITEUR');
    trigger().click();
    fixture.detectChanges();
    expect(items().map((li) => li.getAttribute('aria-selected'))).toEqual(['false', 'false', 'true']);
  });

  it('does not open when disabled', () => {
    host.control.disable();
    fixture.detectChanges();
    trigger().click();
    fixture.detectChanges();
    expect(items().length).toBe(0);
    expect(trigger().disabled).toBeTrue();
  });

  describe('where one types to search', () => {
    const field = (): HTMLInputElement => fixture.nativeElement.querySelector('input');
    const type = (text: string): void => {
      field().value = text;
      field().dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    const press = (k: string): KeyboardEvent => {
      const event = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true });
      field().dispatchEvent(event);
      fixture.detectChanges();
      return event;
    };

    beforeEach(() => {
      host.searchable.set(true);
      fixture.detectChanges();
    });

    it('shows everything when it opens, then only what matches, whatever the capitals and accents', () => {
      field().click();
      fixture.detectChanges();
      expect(items().length).toBe(3);

      type('ÀUD');
      expect(items().map((li) => li.querySelector('b')!.textContent)).toEqual(['Auditor']);
      press('Enter');
      expect(host.control.value).toBe('AUDITEUR');
      expect(items().length).toBe(0);
      expect(field().value).toBe('Auditor');
    });

    it('says when nothing matches, and Enter then chooses nothing', () => {
      type('zzz');
      expect(items().length).toBe(0);
      expect(document.querySelector('ul.pnl .nores')!.textContent).toContain('zzz');
      press('ArrowDown');
      press('Enter');
      expect(host.control.value).toBe('');
    });

    it('lets the person type a space, and gives the chosen name back when the search is left', () => {
      host.control.setValue('JURY');
      type('acad');
      expect(press(' ').defaultPrevented).toBeFalse();
      press('Escape');
      expect(host.escaped).withContext('closes the list, not the form around it').toBeFalse();
      expect(field().value).toBe('Jury Member');
      expect(host.control.value).toBe('JURY');
    });

    it('limits initial results to 5 recent items and shows all matches as the user types', () => {
      localStorage.removeItem('delibero.recent.test-long');
      host.options = Array.from({ length: 12 }, (_, idx) => ({
        value: `OPT_${idx + 1}`,
        label: `Cohort ${idx + 1}`
      }));
      host.recentKey.set('test-long');
      host.defaultLimit.set(5);
      fixture.detectChanges();

      field().click();
      fixture.detectChanges();
      expect(items().length).toBe(5);

      type('Cohort 11');
      expect(items().map((li) => li.querySelector('b')!.textContent)).toEqual(['Cohort 11']);
      items()[0].click();
      fixture.detectChanges();
      expect(host.control.value).toBe('OPT_11');

      // Re-opening puts the recently chosen item first in the default 5
      field().click();
      fixture.detectChanges();
      expect(items().length).toBe(5);
      expect(items()[0].querySelector('b')!.textContent).toBe('Cohort 11');
      localStorage.removeItem('delibero.recent.test-long');
    });
  });
});
