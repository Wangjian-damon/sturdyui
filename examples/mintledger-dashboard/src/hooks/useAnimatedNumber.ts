import { useEffect, useState } from 'react';

interface AnimatedNumberOptions {
  from?: number;
  delayMs?: number;
  durationMs?: number;
  replayKey?: number | string;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Smooth cubic ease-out number counter synchronized to `replayKey`.
 * Instantly snaps to `target` when `prefers-reduced-motion: reduce` is active
 * (including mid-flight changes triggered by headless static verification gates).
 */
export function useAnimatedNumber(
  target: number,
  options: AnimatedNumberOptions = {}
): number {
  const {
    from = 0,
    delayMs = 0,
    durationMs = 950,
    replayKey = 0,
  } = options;

  const [value, setValue] = useState<number>(() =>
    prefersReducedMotion() ? target : from
  );

  useEffect(() => {
    if (prefersReducedMotion() || durationMs <= 0 || from === target) {
      setValue(target);
      return;
    }

    let rafId = 0;
    let timerId = 0;
    let cancelled = false;

    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    const handleMotionPrefChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        cancelled = true;
        window.clearTimeout(timerId);
        window.cancelAnimationFrame(rafId);
        setValue(target);
      }
    };

    mediaQuery?.addEventListener('change', handleMotionPrefChange);

    setValue(from);

    const startAnimation = () => {
      if (cancelled) return;
      const startTime = performance.now();

      const step = (now: number) => {
        if (cancelled) return;
        const elapsed = now - startTime;
        const progress = Math.min(1, Math.max(0, elapsed / durationMs));
        // Cubic ease-out deceleration matching MOTION.md curve character
        const eased = 1 - Math.pow(1 - progress, 3);
        setValue(Math.round(from + (target - from) * eased));
        if (progress < 1) {
          rafId = window.requestAnimationFrame(step);
        } else {
          setValue(target);
        }
      };

      rafId = window.requestAnimationFrame(step);
    };

    if (delayMs > 0) {
      timerId = window.setTimeout(startAnimation, delayMs);
    } else {
      startAnimation();
    }

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      window.cancelAnimationFrame(rafId);
      mediaQuery?.removeEventListener('change', handleMotionPrefChange);
    };
  }, [target, from, delayMs, durationMs, replayKey]);

  return value;
}
