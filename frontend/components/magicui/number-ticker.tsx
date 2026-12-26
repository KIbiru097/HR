"use client";

import { useEffect, useRef, type ComponentPropsWithoutRef } from "react";
import { useInView, useMotionValue, useReducedMotion, useSpring } from "motion/react";
import { cn } from "@/lib/utils";

interface NumberTickerProps extends ComponentPropsWithoutRef<"span"> {
  value: number;
  startValue?: number;
  direction?: "up" | "down";
  delay?: number;
  decimalPlaces?: number;
}

function formatNumber(value: number, decimalPlaces: number) {
  return Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimalPlaces,
    maximumFractionDigits: decimalPlaces,
  }).format(Number(value.toFixed(decimalPlaces)));
}

export function NumberTicker({
  value,
  startValue = 0,
  direction = "up",
  delay = 0,
  className,
  decimalPlaces = 0,
  ...props
}: NumberTickerProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const reducedMotion = useReducedMotion();
  const initialValue = direction === "down" ? value : startValue;
  const targetValue = direction === "down" ? startValue : value;
  const motionValue = useMotionValue(reducedMotion ? targetValue : initialValue);
  const springValue = useSpring(motionValue, {
    damping: 60,
    stiffness: 100,
  });
  const isInView = useInView(ref, { once: true, margin: "0px" });

  useEffect(() => {
    if (reducedMotion) {
      if (ref.current) {
        ref.current.textContent = formatNumber(targetValue, decimalPlaces);
      }
      return;
    }

    let timer: ReturnType<typeof setTimeout> | null = null;
    if (isInView) {
      timer = setTimeout(() => {
        motionValue.set(targetValue);
      }, delay * 1000);
    }
    return () => {
      if (timer !== null) clearTimeout(timer);
    };
  }, [motionValue, isInView, delay, targetValue, reducedMotion, decimalPlaces]);

  useEffect(
    () =>
      springValue.on("change", (latest) => {
        if (ref.current && !reducedMotion) {
          ref.current.textContent = formatNumber(latest, decimalPlaces);
        }
      }),
    [springValue, decimalPlaces, reducedMotion]
  );

  return (
    <span
      ref={ref}
      className={cn("inline-block tracking-tight tabular-nums text-foreground", className)}
      {...props}
    >
      {formatNumber(reducedMotion ? targetValue : initialValue, decimalPlaces)}
    </span>
  );
}
