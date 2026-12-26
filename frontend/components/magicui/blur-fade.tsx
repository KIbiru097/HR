"use client";

import { useRef } from "react";
import {
  motion,
  useInView,
  useReducedMotion,
  type MotionProps,
  type UseInViewOptions,
} from "motion/react";

type MarginType = UseInViewOptions["margin"];

interface BlurFadeProps extends MotionProps {
  children: React.ReactNode;
  className?: string;
  duration?: number;
  delay?: number;
  offset?: number;
  direction?: "up" | "down" | "left" | "right";
  inView?: boolean;
  inViewMargin?: MarginType;
}

export function BlurFade({
  children,
  className,
  duration = 0.28,
  delay = 0,
  offset = 8,
  direction = "up",
  inView = false,
  inViewMargin = "-20px",
  ...props
}: BlurFadeProps) {
  const ref = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const inViewResult = useInView(ref, { once: true, margin: inViewMargin });
  const isInView = !inView || inViewResult;

  if (reducedMotion) {
    return <div className={className}>{children}</div>;
  }

  const axis = direction === "left" || direction === "right" ? "x" : "y";
  const initialOffset = direction === "right" || direction === "down" ? -offset : offset;

  return (
    <motion.div
      ref={ref}
      initial={{ [axis]: initialOffset, opacity: 0 }}
      animate={isInView ? { [axis]: 0, opacity: 1 } : { [axis]: initialOffset, opacity: 0 }}
      transition={{ delay, duration, ease: "easeOut" }}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}
