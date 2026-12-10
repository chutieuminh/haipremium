import { useEffect, useRef, useState } from 'react';

const prefersReducedMotion = () =>
  typeof window !== 'undefined'
  && typeof window.matchMedia === 'function'
  && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Subtle 3D micro-tilt (2.5°–3.5°) + 1px hairline border spotlight handlers.
 * Skips touch pointers and respects prefers-reduced-motion.
 */
export function createMicroTiltHandlers(maxDeg = 3.2) {
  const pending = new Map();
  return {
    onPointerMove(event) {
      if (event.pointerType === 'touch' || prefersReducedMotion()) return;
      const el = event.currentTarget;
      if (!el || el.getAttribute('aria-disabled') === 'true' || el.disabled) return;
      const existing = pending.get(el);
      if (existing) { existing.x = event.clientX; existing.y = event.clientY; return; }
      const next = { x: event.clientX, y: event.clientY, frame: 0 };
      pending.set(el, next);
      next.frame = window.requestAnimationFrame(() => {
        pending.delete(el);
        if (!el.isConnected || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
        const rect = el.getBoundingClientRect();
        if (!rect.width || !rect.height) return;

        const px = Math.max(0, Math.min(1, (next.x - rect.left) / rect.width));
        const py = Math.max(0, Math.min(1, (next.y - rect.top) / rect.height));
        const rx = (0.5 - py) * maxDeg * 2;
        const ry = (px - 0.5) * maxDeg * 2;

        el.classList.remove('is-resting');
        el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
        el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
        el.style.transform = `perspective(1000px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-2px)`;
      });
    },
    onPointerLeave(event) {
      const el = event.currentTarget;
      if (!el) return;
      const next = pending.get(el);
      if (next) { window.cancelAnimationFrame(next.frame); pending.delete(el); }
      el.classList.add('is-resting');
      el.style.transform = '';
    },
  };
}

/**
 * Smoothly rolls numeric values (e.g. cart total) over a short 220ms cubic-out curve.
 */
export function useRollingNumber(target, duration = 220) {
  const numericTarget = Number(target || 0);
  const [displayed, setDisplayed] = useState(numericTarget);
  const currentRef = useRef(numericTarget);

  useEffect(() => {
    if (prefersReducedMotion()) {
      currentRef.current = numericTarget;
      setDisplayed(numericTarget);
      return undefined;
    }

    const from = currentRef.current;
    if (from === numericTarget) return undefined;

    const start = Date.now();
    let frameId = 0;

    const tick = () => {
      const elapsed = Date.now() - start;
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextValue = from + (numericTarget - from) * eased;
      currentRef.current = nextValue;
      setDisplayed(progress < 1 ? Math.round(nextValue) : numericTarget);
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        currentRef.current = numericTarget;
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => {
      if (frameId && typeof window !== 'undefined' && window.cancelAnimationFrame) {
        window.cancelAnimationFrame(frameId);
      }
    };
  }, [numericTarget, duration]);

  return displayed;
}
