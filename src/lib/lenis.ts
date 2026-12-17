export interface LenisOptions {
  duration?: number;
  easing?: (t: number) => number;
  smoothWheel?: boolean;
  wheelMultiplier?: number;
}

export default class Lenis {
  private targetScroll = 0;
  private animatedScroll = 0;
  private isScrolling = false;
  private isStopped = false;
  private duration: number;
  private easing: (t: number) => number;
  private smoothWheel: boolean;
  private wheelMultiplier: number;
  private startScroll = 0;
  private startTime = 0;
  private lastRafTime = 0;

  constructor(options: LenisOptions = {}) {
    this.duration = options.duration ?? 1.15;
    this.easing =
      options.easing ?? ((t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)));
    this.smoothWheel = options.smoothWheel ?? true;
    this.wheelMultiplier = options.wheelMultiplier ?? 1;

    if (typeof window !== 'undefined') {
      document.documentElement.classList.add('lenis', 'lenis-smooth');
      this.targetScroll = window.scrollY;
      this.animatedScroll = window.scrollY;

      if (this.smoothWheel) {
        window.addEventListener('wheel', this.onWheel, { passive: false });
        window.addEventListener('scroll', this.onNativeScroll, { passive: true });
      }
    }
  }

  private get maxScroll(): number {
    return Math.max(
      0,
      document.documentElement.scrollHeight - window.innerHeight
    );
  }

  private onNativeScroll = () => {
    if (!this.isScrolling) {
      this.targetScroll = window.scrollY;
      this.animatedScroll = window.scrollY;
    }
  };

  private onWheel = (e: WheelEvent) => {
    if (this.isStopped || e.ctrlKey || e.metaKey) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-lenis-prevent]')) return;

    // Allow horizontal scroll containers to scroll natively
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;

    e.preventDefault();

    const delta = e.deltaY * this.wheelMultiplier;
    this.startScroll = this.animatedScroll;
    this.targetScroll = Math.max(
      0,
      Math.min(this.maxScroll, this.targetScroll + delta)
    );
    this.startTime = this.lastRafTime || performance.now();
    this.isScrolling = true;
  };

  public raf(time: number) {
    this.lastRafTime = time;
    if (!this.isScrolling || this.isStopped) return;

    const elapsed = Math.max(0, (time - this.startTime) / 1000);
    const progress = Math.min(1, elapsed / this.duration);
    const eased = this.easing(progress);

    this.animatedScroll =
      this.startScroll + (this.targetScroll - this.startScroll) * eased;

    window.scrollTo(0, this.animatedScroll);

    if (progress >= 1 || Math.abs(this.targetScroll - this.animatedScroll) < 0.4) {
      this.animatedScroll = this.targetScroll;
      window.scrollTo(0, this.targetScroll);
      this.isScrolling = false;
    }
  }

  public scrollTo(target: number | string | HTMLElement) {
    let dest = 0;
    if (typeof target === 'number') {
      dest = target;
    } else if (typeof target === 'string') {
      const el = document.querySelector(target);
      if (el) dest = el.getBoundingClientRect().top + window.scrollY;
    } else if (target instanceof HTMLElement) {
      dest = target.getBoundingClientRect().top + window.scrollY;
    }
    this.startScroll = window.scrollY;
    this.animatedScroll = window.scrollY;
    this.targetScroll = Math.max(0, Math.min(this.maxScroll, dest));
    this.startTime = this.lastRafTime || performance.now();
    this.isScrolling = true;
  }

  public stop() {
    this.isStopped = true;
    document.documentElement.classList.add('lenis-stopped');
  }

  public start() {
    this.isStopped = false;
    document.documentElement.classList.remove('lenis-stopped');
  }

  public destroy() {
    if (typeof window !== 'undefined') {
      window.removeEventListener('wheel', this.onWheel);
      window.removeEventListener('scroll', this.onNativeScroll);
      document.documentElement.classList.remove(
        'lenis',
        'lenis-smooth',
        'lenis-stopped'
      );
    }
  }
}
