import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';

const REDUCED = '(prefers-reduced-motion: reduce)';

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(REDUCED).matches;
}

/** Tweens from the previous value to the new one. Returns the target at once when motion is reduced. */
export function useAnimatedNumber(target: number, duration = 500): number {
  const [shown, setShown] = useState(target);
  const from = useRef(target);

  useEffect(() => {
    const start = from.current;
    if (start === target) return;
    if (prefersReducedMotion()) {
      from.current = target;
      setShown(target);
      return;
    }
    let frame = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / duration);
      const eased = 1 - (1 - t) ** 3;
      const value = start + (target - start) * eased;
      from.current = value;
      setShown(value);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);

  return shown;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Measures the element matching `selector` inside `ref`, relative to it.
 * Used to slide one indicator under the selected option.
 */
export function useIndicator(ref: RefObject<HTMLElement | null>, selector: string, dep: unknown): Box | null {
  const [box, setBox] = useState<Box | null>(null);

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const measure = () => {
      const el = root.querySelector<HTMLElement>(selector);
      if (!el) {
        setBox(null);
        return;
      }
      const a = root.getBoundingClientRect();
      const b = el.getBoundingClientRect();
      const next = {
        x: b.left - a.left - root.clientLeft + root.scrollLeft,
        y: b.top - a.top - root.clientTop + root.scrollTop,
        w: b.width,
        h: b.height,
      };
      setBox((prev) => (prev && prev.x === next.x && prev.y === next.y && prev.w === next.w && prev.h === next.h ? prev : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
  }, [ref, selector, dep]);

  return box;
}

/** Id of the section nearest the top of the viewport, for the nav highlight. */
export function useActiveSection(ids: readonly string[]): string {
  const [active, setActive] = useState(ids[0] ?? '');

  useEffect(() => {
    const onScroll = () => {
      let current = ids[0] ?? '';
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= 140) current = id;
      }
      // The last section may be too short to reach the top of the viewport.
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      setActive(atBottom ? (ids[ids.length - 1] ?? current) : current);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [ids]);

  return active;
}

/** Plays a short Web Animations effect, unless motion is reduced. */
export function pulse(el: Element | null, keyframes: Keyframe[], duration = 180): void {
  if (!el || prefersReducedMotion() || typeof el.animate !== 'function') return;
  el.animate(keyframes, { duration, easing: 'cubic-bezier(.2,.8,.2,1)' });
}
