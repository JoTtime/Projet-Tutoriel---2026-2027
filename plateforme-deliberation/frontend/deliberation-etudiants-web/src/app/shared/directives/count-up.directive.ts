import { Directive, ElementRef, effect, inject, input } from '@angular/core';

/**
 * Counts from 0 (or the previous value) up to the number, then stops: <strong [countUp]="214"></strong>.
 * Shows the final value at once when the user prefers less motion.
 */
@Directive({ selector: '[countUp]' })
export class CountUpDirective {
  readonly countUp = input.required<number>();
  /** Digits after the decimal point. */
  readonly countDecimals = input(0);
  readonly countSuffix = input('');
  /** Locale used to group the digits ("35 294"); without it the number is written plain. */
  readonly countLocale = input<string | null>(null);

  private readonly el = inject(ElementRef<HTMLElement>);
  private shown = 0;
  private frame = 0;

  constructor() {
    effect((onCleanup) => {
      const target = this.countUp();
      const decimals = this.countDecimals();
      const suffix = this.countSuffix();
      const locale = this.countLocale();
      const from = this.shown;
      const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const write = (v: number) => {
        this.shown = v;
        this.el.nativeElement.textContent =
          (locale
            ? v.toLocaleString(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
            : v.toFixed(decimals)) + suffix;
      };
      if (reduced || from === target) {
        write(target);
        return;
      }
      const duration = 1100;
      const start = performance.now();
      const step = (now: number) => {
        // The first frame can be stamped a little before `start`: never go below the starting value.
        const t = Math.min(1, Math.max(0, (now - start) / duration));
        const eased = 1 - Math.pow(1 - t, 4);
        write(from + (target - from) * eased);
        if (t < 1) {
          this.frame = requestAnimationFrame(step);
        }
      };
      this.frame = requestAnimationFrame(step);
      onCleanup(() => cancelAnimationFrame(this.frame));
    });
  }
}
