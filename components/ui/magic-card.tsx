"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";

export interface MagicCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children?: React.ReactNode;
  className?: string;
  gradientSize?: number;
  gradientColor?: string;
  gradientOpacity?: number;
  gradientFrom?: string;
  gradientTo?: string;
}

/**
 * Interactive pointer-tracking spotlight & gradient-border card following
 * the @magicui/magic-card contract, compatible with both light and dark modes.
 */
export function MagicCard({
  children,
  className,
  gradientSize = 220,
  gradientColor,
  gradientOpacity = 0.75,
  gradientFrom = "#9E7AFF",
  gradientTo = "#38BDF8",
  ...rest
}: MagicCardProps) {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number; active: boolean }>({
    x: -gradientSize,
    y: -gradientSize,
    active: false,
  });

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = mounted ? resolvedTheme === "dark" : false;
  const resolvedGradientColor =
    gradientColor ?? (isDark ? "#262626" : "#D9D9D955");

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const rect = cardRef.current?.getBoundingClientRect();
      if (!rect) return;
      setPos({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        active: true,
      });
    },
    []
  );

  const handlePointerLeave = useCallback(() => {
    setPos((prev) => ({ ...prev, active: false }));
  }, []);

  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={cn(
        "group relative rounded-[20px] p-[1px] transition-shadow duration-300",
        "bg-[var(--border-soft)] hover:shadow-[0_14px_34px_rgba(6,18,26,0.08)] dark:hover:shadow-[0_16px_40px_rgba(0,0,0,0.45)]",
        className
      )}
      {...rest}
    >
      {/* Dynamic pointer-following border highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-300"
        style={{
          opacity: pos.active ? 1 : 0,
          background: `radial-gradient(${gradientSize}px circle at ${pos.x}px ${pos.y}px, ${gradientFrom}, ${gradientTo}, transparent 75%)`,
        }}
      />

      {/* Inner surface */}
      <div className="relative z-10 h-full w-full rounded-[19px] bg-[var(--surface)] overflow-hidden">
        {/* Soft inner spotlight wash */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-300"
          style={{
            opacity: pos.active ? gradientOpacity : 0,
            background: `radial-gradient(${gradientSize}px circle at ${pos.x}px ${pos.y}px, ${resolvedGradientColor}, transparent 80%)`,
          }}
        />
        <div className="relative z-10 h-full">{children}</div>
      </div>
    </div>
  );
}
