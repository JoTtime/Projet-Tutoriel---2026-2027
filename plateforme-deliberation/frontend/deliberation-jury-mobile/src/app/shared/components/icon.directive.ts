import { Directive, ElementRef, Renderer2, effect, inject, input } from '@angular/core';

/**
 * Stroke icon from the sprite of index.html: <svg class="i" icon="bell"></svg>.
 * The <svg> stays in the template of the page, so the page styles can size it.
 */
@Directive({
  selector: 'svg[icon]',
  host: { 'aria-hidden': 'true', focusable: 'false' }
})
export class IconDirective {
  readonly icon = input.required<string>();

  constructor() {
    const renderer = inject(Renderer2);
    const svg = inject<ElementRef<SVGSVGElement>>(ElementRef).nativeElement;
    const use = renderer.createElement('use', 'svg') as SVGUseElement;
    renderer.appendChild(svg, use);
    effect(() => renderer.setAttribute(use, 'href', `#i-${this.icon()}`));
  }
}
