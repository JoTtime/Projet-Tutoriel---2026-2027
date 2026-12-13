import { DestroyRef, Directive, ElementRef, NgZone, afterNextRender, inject, output } from '@angular/core';
import { GestureDetail, createGesture } from '@ionic/angular/standalone';

/** Drag the sheet down by this share of its height, or flick it at this speed (px/ms), to close it. */
const CLOSE_SHARE = 0.28;
const CLOSE_SPEED = 0.45;
const SETTLE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

/**
 * Swipe down to close a sheet that rises from the bottom: the sheet follows the finger and the page behind
 * it lightens; on release the sheet closes (dragged far enough, or flicked) or slides back up.
 * A drag that starts in content scrolled down scrolls that content instead.
 *
 * - In an <ion-modal> (Profile sheets): the modal is dismissed, as a tap on its backdrop does.
 * - In <app-sheet> (file sheets on Home and Files): "swipeClose" is emitted and the sheet closes itself.
 *
 * The sheet is moved with the CSS "translate" property and the backdrop dimmed with "filter": the opening
 * and closing animations drive "transform" and "opacity", and the two combine instead of fighting.
 */
@Directive({ selector: '[appSwipeClose]' })
export class SwipeCloseDirective {
  readonly swipeClose = output<void>();

  private readonly host = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
  private readonly zone = inject(NgZone);
  /** What moves (the sheet, or the modal around it), what dims (backdrop or scrim), and the sheet's height. */
  private sheet: HTMLElement = this.host;
  private dim: HTMLElement | null = null;
  private height = 1;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const gesture = this.zone.runOutsideAngular(() =>
        createGesture({
          el: this.host,
          gestureName: 'swipe-close',
          gesturePriority: 110,
          direction: 'y',
          threshold: 10,
          canStart: (d) => !this.inScrolledContent(d.event.target),
          onStart: () => this.start(),
          onMove: (d) => this.move(d),
          onEnd: (d) => this.end(d)
        })
      );
      gesture.enable();
      destroyRef.onDestroy(() => gesture.destroy());
    });
  }

  private start(): void {
    const root = this.modal()?.shadowRoot;
    this.sheet = root?.querySelector<HTMLElement>('.modal-wrapper') ?? this.host;
    const scrim = this.host.previousElementSibling as HTMLElement | null;
    this.dim = root?.querySelector<HTMLElement>('ion-backdrop') ?? (scrim?.classList.contains('scrim') ? scrim : null);
    this.height = Math.max(1, this.sheet.getBoundingClientRect().height);
    this.sheet.style.transition = 'none';
    if (this.dim) {
      this.dim.style.transition = 'none';
    }
  }

  private move(d: GestureDetail): void {
    const dy = Math.max(0, d.deltaY);
    this.sheet.style.translate = `0 ${dy}px`;
    if (this.dim) {
      this.dim.style.filter = `opacity(${1 - Math.min(1, dy / this.height)})`;
    }
  }

  private end(d: GestureDetail): void {
    const dy = Math.max(0, d.deltaY);
    if (dy > this.height * CLOSE_SHARE || (d.velocityY > CLOSE_SPEED && dy > 12)) {
      this.close();
    } else {
      this.settleBack();
    }
  }

  private close(): void {
    const modal = this.modal();
    if (modal) {
      // The modal stays in the page to open again later: clear the drag once it is gone.
      const sheet = this.sheet;
      const dim = this.dim;
      modal.addEventListener('ionModalDidDismiss', () => clear(sheet, dim), { once: true });
      void modal.dismiss(undefined, 'gesture');
    }
    this.zone.run(() => this.swipeClose.emit());
  }

  private settleBack(): void {
    const sheet = this.sheet;
    const dim = this.dim;
    sheet.style.transition = `translate 0.3s ${SETTLE}`;
    sheet.style.translate = '0 0';
    if (dim) {
      dim.style.transition = 'filter 0.3s ease';
      dim.style.filter = 'opacity(1)';
    }
    setTimeout(() => clear(sheet, dim), 320);
  }

  private modal(): HTMLIonModalElement | null {
    return this.host.closest('ion-modal');
  }

  /** True when the finger is on content that is scrolled down: the drag then scrolls it back up. */
  private inScrolledContent(target: EventTarget | null): boolean {
    for (let el = target instanceof Element ? target : null; el; el = el.parentElement) {
      if (el.scrollTop > 0) {
        return true;
      }
      if (el === this.host) {
        return false;
      }
    }
    return false;
  }
}

function clear(sheet: HTMLElement, dim: HTMLElement | null): void {
  sheet.style.removeProperty('translate');
  sheet.style.removeProperty('transition');
  dim?.style.removeProperty('filter');
  dim?.style.removeProperty('transition');
}
