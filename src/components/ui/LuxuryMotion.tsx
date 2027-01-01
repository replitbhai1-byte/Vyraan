import {
  animate,
  motion,
  useInView,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import { useEffect, useRef, type ReactNode } from 'react';

/**
 * Shared luxury fashion motion choreography constants.
 * Smooth, poised deceleration inspired by editorial flagship houses.
 */
export const LUXURY_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const LUXURY_SPRING = { type: 'spring' as const, stiffness: 320, damping: 32, mass: 0.9 };
export const LUXURY_VIEWPORT = { once: true, amount: 'some' as const };

/**
 * Ultra-fine top scroll progress hairline across the viewport.
 */
export function ScrollProgressBar({ className = '' }: { className?: string }) {
  const { scrollYProgress } = useScroll();
  const smooth = useSpring(scrollYProgress, { stiffness: 180, damping: 30, restDelta: 0.001 });
  const reduced = useReducedMotion();

  if (reduced) return null;

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX: smooth, transformOrigin: '0% 50%' }}
      className={`pointer-events-none fixed inset-x-0 top-0 z-[70] h-[2px] bg-gradient-to-r from-[#111315] via-[#6B645A] to-[#111315] ${className}`}
    />
  );
}

/**
 * Editorial scroll-triggered reveal with subtle rise and scale.
 * Uses amount: 'some' so tall sections on mobile never get stuck invisible.
 */
export function RevealSection({
  children,
  className = '',
  delay = 0,
  y = 22,
  duration = 0.68,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  duration?: number;
}) {
  const reduced = useReducedMotion();
  if (reduced) return <div className={className}>{children}</div>;

  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={LUXURY_VIEWPORT}
      transition={{ duration, delay, ease: LUXURY_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Editorial container that orchestrates staggered child card reveals.
 */
export function StaggerGrid({
  children,
  className = '',
  stagger = 0.06,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  stagger?: number;
  delay?: number;
}) {
  const reduced = useReducedMotion();
  if (reduced) return <div className={className}>{children}</div>;

  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={LUXURY_VIEWPORT}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: stagger,
            delayChildren: delay,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = '',
  y = 18,
}: {
  children: ReactNode;
  className?: string;
  y?: number;
}) {
  const reduced = useReducedMotion();
  if (reduced) return <div className={className}>{children}</div>;

  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.56, ease: LUXURY_EASE },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Smooth editorial hairline divider that draws horizontally across the frame on scroll.
 */
export function LuxuryLine({ className = '' }: { className?: string }) {
  const reduced = useReducedMotion();
  if (reduced) {
    return <div className={`h-px w-full bg-current opacity-15 ${className}`} aria-hidden="true" />;
  }

  return (
    <motion.div
      aria-hidden="true"
      initial={{ scaleX: 0, opacity: 0 }}
      whileInView={{ scaleX: 1, opacity: 0.16 }}
      viewport={LUXURY_VIEWPORT}
      transition={{ duration: 0.85, ease: LUXURY_EASE }}
      style={{ transformOrigin: '0% 50%' }}
      className={`h-px w-full bg-current ${className}`}
    />
  );
}

/**
 * Subtle scroll-linked parallax wrapper for editorial imagery.
 */
export function ParallaxFrame({
  children,
  className = '',
  offset = 24,
}: {
  children: ReactNode;
  className?: string;
  offset?: number;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });
  const y = useTransform(scrollYProgress, [0, 1], [-offset, offset]);

  return (
    <div ref={ref} className={`relative overflow-hidden ${className}`}>
      {reduced ? (
        children
      ) : (
        <motion.div style={{ y }} className="h-full w-full will-change-transform">
          {children}
        </motion.div>
      )}
    </div>
  );
}

/**
 * Smooth animated numeric counter for KPI dashboards, revenue, and stock metrics.
 */
export function AnimatedNumber({
  value,
  prefix = '',
  suffix = '',
  duration = 0.85,
  format = (n) => Math.round(n).toLocaleString('en-IN'),
  className = '',
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  duration?: number;
  format?: (n: number) => string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const isInView = useInView(ref, { once: true, amount: 'some' });
  const reduced = useReducedMotion();
  const prevValueRef = useRef<number>(0);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (!isInView) return;
    if (reduced) {
      node.textContent = `${prefix}${format(value)}${suffix}`;
      prevValueRef.current = value;
      return;
    }

    const from = prevValueRef.current;
    const controls = animate(from, value, {
      duration,
      ease: LUXURY_EASE,
      onUpdate(latest) {
        node.textContent = `${prefix}${format(latest)}${suffix}`;
      },
    });
    prevValueRef.current = value;
    return () => controls.stop();
  }, [value, isInView, reduced, prefix, suffix, duration, format]);

  return (
    <span ref={ref} className={`tabular-nums ${className}`}>
      {prefix}
      {format(reduced ? value : prevValueRef.current)}
      {suffix}
    </span>
  );
}

/**
 * Subtle route / panel entrance wrapper for seamless SPA page switches.
 */
export function PageTransition({
  routeKey,
  children,
  className = '',
}: {
  routeKey: string;
  children: ReactNode;
  className?: string;
}) {
  const reduced = useReducedMotion();
  if (reduced) return <div className={className}>{children}</div>;

  return (
    <motion.div
      key={routeKey}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34, ease: LUXURY_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
