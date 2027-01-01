import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';

import { SelectOption } from '../select/select.component';
import { MultiSelectComponent } from './multi-select.component';

const OPTIONS: SelectOption[] = [
  { value: 'GESTIONNAIRE', label: 'Academic Officer', badge: 'Web', hint: 'Imports marks' },
  { value: 'JURY', label: 'Jury Member', badge: 'Mobile', badgeTone: 'amber' },
  { value: 'AUDITEUR', label: 'Auditor', badge: 'Web' }
];

@Component({
  imports: [ReactiveFormsModule, MultiSelectComponent],
  template: `<div (keydown.escape)="escaped = true">
    <app-multi-select
      inputId="ms"
      [formControl]="control"
      [options]="options"
      [recentKey]="recentKey()"
      [defaultLimit]="defaultLimit()"
      [selectAllLabel]="selectAllLabel()"
      placeholder="Choose roles"
    />
  </div>`
})
class HostComponent {
  control = new FormControl<string[]>([], { nonNullable: true });
  options = OPTIONS;
  readonly recentKey = signal<string | null>(null);
  readonly defaultLimit = signal<number>(0);
  readonly selectAllLabel = signal<string>('');
  escaped = false;
}

describe('MultiSelectComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;

  const field = (): HTMLInputElement => fixture.nativeElement.querySelector('input');
  const chips = (): HTMLElement[] => Array.from(fixture.nativeElement.querySelectorAll('.chip'));
  const items = (): HTMLElement[] => Array.from(document.querySelectorAll('ul.pnl li[role="option"]'));
  const type = (text: string): void => {
    field().value = text;
    field().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const press = (k: string): void => {
    field().dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    fixture.detectChanges();
  };

  beforeEach(() => {
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('toggles multiple options while staying open and renders chips with remove buttons', () => {
    field().focus();
    field().dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    expect(items().length).toBe(3);

    items()[0].click();
    fixture.detectChanges();
    items()[1].click();
    fixture.detectChanges();

    expect(host.control.value).toEqual(['GESTIONNAIRE', 'JURY']);
    expect(items().length).toBe(3); // stays open for multi-picking
    expect(chips().map((c) => c.querySelector('.clbl')!.textContent)).toEqual(['Academic Officer', 'Jury Member']);

    // Removing a chip drops only that item
    (chips()[0].querySelector('button.rm') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(host.control.value).toEqual(['JURY']);
  });

  it('filters case- and accent-insensitively and toggles via keyboard', () => {
    type('Àud');
    expect(items().map((li) => li.querySelector('b')!.textContent)).toEqual(['Auditor']);
    press('Enter');
    expect(host.control.value).toEqual(['AUDITEUR']);

    // Backspace on empty search removes the last chip
    press('Backspace');
    expect(host.control.value).toEqual([]);
  });

  it('closes on Escape without closing a surrounding modal', () => {
    field().dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    expect(items().length).toBe(3);

    press('Escape');
    expect(items().length).toBe(0);
    expect(host.escaped).toBeFalse();
  });

  it('supports Select all and Clear shortcuts when configured', () => {
    host.selectAllLabel.set('Select all');
    fixture.detectChanges();
    field().dispatchEvent(new Event('focus'));
    fixture.detectChanges();

    const selectAllBtn = document.querySelector('ul.pnl button.bk:not(.clr)') as HTMLButtonElement;
    selectAllBtn.click();
    fixture.detectChanges();
    expect(host.control.value).toEqual(['GESTIONNAIRE', 'JURY', 'AUDITEUR']);

    const clearBtn = document.querySelector('ul.pnl button.bk.clr') as HTMLButtonElement;
    clearBtn.click();
    fixture.detectChanges();
    expect(host.control.value).toEqual([]);
  });

  it('limits default options to recent N and reveals all matches while typing', () => {
    localStorage.removeItem('delibero.recent.ms-test');
    host.options = Array.from({ length: 10 }, (_, idx) => ({
      value: `S${idx + 1}`,
      label: `School ${idx + 1}`
    }));
    host.recentKey.set('ms-test');
    host.defaultLimit.set(5);
    fixture.detectChanges();

    field().dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    expect(items().length).toBe(5);

    type('School 9');
    expect(items().map((li) => li.querySelector('b')!.textContent)).toEqual(['School 9']);
    items()[0].click();
    fixture.detectChanges();
    expect(host.control.value).toEqual(['S9']);
    localStorage.removeItem('delibero.recent.ms-test');
  });

  it('hides remove buttons and refuses to open when disabled', () => {
    host.control.setValue(['GESTIONNAIRE']);
    host.control.disable();
    fixture.detectChanges();

    expect(chips().length).toBe(1);
    expect(chips()[0].querySelector('button.rm')).toBeNull();
    field().dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    expect(items().length).toBe(0);
  });
});
