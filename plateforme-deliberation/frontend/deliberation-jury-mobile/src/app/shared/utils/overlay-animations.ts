import { createAnimation } from '@ionic/angular/standalone';

type Side = 'left' | 'right' | 'bottom';
type IonAnimation = ReturnType<typeof createAnimation>;

const OFF_SCREEN: Record<Side, string> = {
  left: 'translateX(-102%)',
  right: 'translateX(102%)',
  bottom: 'translateY(105%)'
};

/**
 * Modal animations of the mock-ups: the session drawer comes from the left, the profile
 * sub-pages from the right and the sign-out sheet from the bottom (0.28 s, same easing).
 */
export function slideIn(side: Side): (baseEl: HTMLElement) => IonAnimation {
  return (baseEl: HTMLElement) => {
    const root = baseEl.shadowRoot;
    const backdrop = createAnimation()
      .addElement(root?.querySelector('ion-backdrop') ?? [])
      .fromTo('opacity', '0.01', 'var(--backdrop-opacity)')
      .beforeStyles({ 'pointer-events': 'none' })
      .afterClearStyles(['pointer-events']);
    const wrapper = createAnimation()
      .addElement(root?.querySelector('.modal-wrapper') ?? [])
      .fromTo('transform', OFF_SCREEN[side], 'translate(0, 0)')
      .fromTo('opacity', '1', '1');
    return createAnimation()
      .addElement(baseEl)
      .easing('cubic-bezier(0.2, 0.8, 0.2, 1)')
      .duration(280)
      .addAnimation([backdrop, wrapper]);
  };
}

export function slideOut(side: Side): (baseEl: HTMLElement) => IonAnimation {
  return (baseEl: HTMLElement) => slideIn(side)(baseEl).direction('reverse');
}
