import { Component } from '@angular/core';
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
  template: `<div (keydown.escape)="escaped = true"><app-select inputId="r" [formControl]="control" [options]="options" placeholder="Choose a role" /></div>`
})
class HostComponent {
  control = new FormControl<string>('', { nonNullable: true });
  options = OPTIONS;
  escaped = false;
}

describe('SelectComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  const trigger = (): HTMLButtonElement => fixture.nativeElement.querySelector('button.trg');
  const items = (): HTMLElement[] => Array.from(fixture.nativeElement.querySelectorAll('li[role="option"]'));
  const key = (k: string): void => {
    trigger().dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    fixture.detectChanges();
  };

  beforeEach(() => {
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
  });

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
});
