import { gsap } from 'gsap';

export class BloomSequence {
  constructor(scene, elements, duration) {
    this.scene = scene;
    this.elements = elements;
    this.duration = duration;
  }

  start() {
    this.timeline?.kill();
    const { opening, dedication, skip, controls } = this.elements;
    const still = this.scene.motion.matches;
    this.scene.resetGarden();
    this.scene.intro = 0;
    this.scene.canvas.classList.remove('interactive');
    dedication.scrollTop = 0;
    dedication.hidden = true;
    controls.hidden = true;
    skip.hidden = still;
    opening.inert = true;
    skip.focus({ preventScroll: true });
    if (still) {
      opening.hidden = true;
      this.complete();
      return;
    }

    this.timeline = gsap.timeline({ onComplete: () => this.complete() });
    this.timeline.to(opening, {
      opacity: 0, y: -12, duration: 0.72, ease: 'power2.in',
      onComplete: () => { opening.hidden = true; }
    }, 0);
    this.timeline.to(this.scene, { intro: 1, duration: this.duration, ease: 'none' }, 0);
  }

  complete() {
    this.timeline?.kill();
    this.timeline = null;
    const { opening, dedication, skip, controls, title } = this.elements;
    const active = document.activeElement;
    const moveFocus = active === document.body || opening.contains(active) || active === skip;
    opening.hidden = true;
    skip.hidden = true;
    this.scene.intro = 1;
    this.scene.canvas.classList.add('interactive');
    dedication.hidden = false;
    controls.hidden = false;
    this.scene.onReveal?.();
    if (moveFocus) title.focus({ preventScroll: true });

    if (!this.scene.motion.matches) {
      gsap.fromTo([...dedication.children, controls], { opacity: 0, y: 12 }, {
        opacity: 1, y: 0, duration: 0.78, stagger: 0.14, ease: 'power2.out',
        clearProps: 'opacity,transform', overwrite: true
      });
    }
  }

  pause(hidden) {
    this.timeline?.paused(hidden);
  }

  dispose() {
    this.timeline?.kill();
    gsap.killTweensOf([this.elements.opening, ...this.elements.dedication.children, this.elements.controls]);
  }
}
