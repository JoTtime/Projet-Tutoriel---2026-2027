import { Directive, ElementRef, OnDestroy, OnInit, inject } from '@angular/core';
import { DOCUMENT } from '@angular/common';

/**
 * Moves the element to the end of <body> while it exists. A pop-up (position: fixed) written inside a page
 * would otherwise live in the page's stacking context, under the header, and could be partly covered or
 * trapped by it. At the root of the document nothing can sit over it.
 */
@Directive({ selector: '[appPortal]' })
export class PortalDirective implements OnInit, OnDestroy {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly document = inject(DOCUMENT);

  ngOnInit(): void {
    this.document.body.appendChild(this.el);
  }

  ngOnDestroy(): void {
    this.el.remove();
  }
}
