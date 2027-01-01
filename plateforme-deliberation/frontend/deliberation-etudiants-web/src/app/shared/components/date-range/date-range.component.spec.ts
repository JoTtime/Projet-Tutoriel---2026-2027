import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DateRangeComponent, DateRangeValue } from './date-range.component';

@Component({
  imports: [DateRangeComponent],
  template: `<app-date-range [from]="from()" [to]="to()" (rangeChange)="onChange($event)" />`
})
class HostComponent {
  readonly from = signal('');
  readonly to = signal('');
  last: DateRangeValue | null = null;

  onChange(v: DateRangeValue): void {
    this.last = v;
    this.from.set(v.from);
    this.to.set(v.to);
  }
}

describe('DateRangeComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;

  const trigger = (): HTMLButtonElement => fixture.nativeElement.querySelector('button.trg');
  const dayButtons = (): HTMLButtonElement[] =>
    Array.from(document.querySelectorAll<HTMLButtonElement>('.pnl button.day'));

  beforeEach(() => {
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('supports click-and-drag across days (e.g. 10 to 18) and updates the range live', () => {
    trigger().click();
    fixture.detectChanges();

    const inMonthDays = dayButtons().filter((b) => !b.classList.contains('out'));
    const day10 = inMonthDays.find((b) => b.textContent?.trim() === '10')!;
    const day18 = inMonthDays.find((b) => b.textContent?.trim() === '18')!;

    day10.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }));
    fixture.detectChanges();
    expect(host.from()).toMatch(/-10$/);
    expect(host.to()).toMatch(/-10$/);

    day18.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
    fixture.detectChanges();
    expect(host.from()).toMatch(/-10$/);
    expect(host.to()).toMatch(/-18$/);

    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    fixture.detectChanges();
    expect(host.from()).toMatch(/-10$/);
    expect(host.to()).toMatch(/-18$/);
    expect(day10.classList.contains('start')).toBeTrue();
    expect(day18.classList.contains('end')).toBeTrue();
  });

  it('supports quick presets and clearing the range', () => {
    trigger().click();
    fixture.detectChanges();

    const presets = Array.from(document.querySelectorAll<HTMLButtonElement>('.pnl .presets button'));
    presets[1].click(); // Last 7 days
    fixture.detectChanges();
    expect(host.from().length).toBe(10);
    expect(host.to().length).toBe(10);
    expect(host.from() < host.to()).toBeTrue();

    const clearBtn = fixture.nativeElement.querySelector('.clr') as HTMLElement;
    clearBtn.click();
    fixture.detectChanges();
    expect(host.from()).toBe('');
    expect(host.to()).toBe('');
  });
});
