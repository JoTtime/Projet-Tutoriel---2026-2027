import { DestroyRef, Directive, ElementRef, afterNextRender, inject, input } from '@angular/core';

import { glassFilter, onSizeChange } from '../utils/liquid-glass';

/**
 * Liquid glass on an element (the real one: the page behind bends at the edges, see liquid-glass.ts).
 * The refraction filter follows the size of the element. Browsers without SVG backdrop filters keep
 * a light frosted glass. Use with a translucent background and a light rim (styles of the element).
 */
@Directive({ selector: '[glass]' })
export class GlassDirective {
  /** Corner radius of the element, in px (half the height for a circle or a pill). */
  readonly glassRadius = input<number | null>(null);
  /** Strength of the bending, in px. */
  readonly glassScale = input(40);

  constructor() {
    const el = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const chromium = /Chrome|Chromium|Edg\//.test(navigator.userAgent);
      const apply = () => {
        const { width, height } = el.getBoundingClientRect();
        if (!chromium || width === 0 || height === 0) {
          el.style.setProperty('backdrop-filter', 'blur(8px) saturate(160%)');
          return;
        }
        const radius = this.glassRadius() ?? Math.min(width, height) / 2;
        const id = glassFilter(width, height, radius, { bezel: Math.min(16, height / 3), scale: this.glassScale() });
        if (id) {
          el.style.setProperty('backdrop-filter', `url(#${id}) saturate(170%) brightness(1.05)`);
        }
      };
      // At most one map per frame; once a rotation or the keyboard has settled, the final size only.
      destroyRef.onDestroy(onSizeChange(el, apply, 120));
    });
  }
}
