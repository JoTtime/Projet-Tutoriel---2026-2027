import { createAnimation } from '@ionic/angular/standalone';

interface NavOptions {
  enteringEl: HTMLElement;
  leavingEl?: HTMLElement;
  direction?: 'forward' | 'back';
}

/**
 * Page change of the app, slow and soft as in the reference video:
 * the old page blurs and fades, the new one comes into focus while rising a little (back: from above).
 */
export function pageTransition(_base: HTMLElement, opts: NavOptions) {
  const back = opts.direction === 'back';
  const entering = createAnimation()
    .addElement(opts.enteringEl)
    .beforeRemoveClass('ion-page-invisible')
    .fromTo('opacity', '0', '1')
    .fromTo('filter', 'blur(14px)', 'blur(0px)')
    .fromTo('transform', back ? 'translateY(-14px) scale(0.99)' : 'translateY(18px) scale(0.99)', 'translateY(0) scale(1)');
  const root = createAnimation().duration(820).easing('cubic-bezier(0.22, 1, 0.36, 1)').addAnimation(entering);
  if (opts.leavingEl) {
    root.addAnimation(
      createAnimation()
        .addElement(opts.leavingEl)
        .duration(420)
        .fromTo('opacity', '1', '0')
        .fromTo('filter', 'blur(0px)', 'blur(12px)')
        .fromTo('transform', 'scale(1)', 'scale(0.985)')
    );
  }
  return root;
}
