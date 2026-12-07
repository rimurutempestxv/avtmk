"use client";

import Link from "next/link";
import type { MouseEventHandler, ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { AnimateIcon } from "@animate-ui/react/icons";
import {
  RippleButton,
  RippleButtonRipples,
} from "@animate-ui/react/primitives/buttons/ripple";
import {
  FlipButton,
  FlipButtonBack,
  FlipButtonFront,
} from "@/components/animate-ui/buttons/flip";
import { LiquidButton } from "@/components/animate-ui/buttons/liquid";
import { BadgeCheck } from "@/components/animate-ui/icons/badge-check";
import { ChartColumn } from "@/components/animate-ui/icons/chart-column";
import { Compass } from "@/components/animate-ui/icons/compass";
import { cn } from "@/lib/utils";

type ActionSize = "sm" | "md" | "lg";

const RESEARCH_SIZE: Record<ActionSize, string> = {
  sm: "h-8 px-3.5 text-[12px] rounded-full gap-1.5",
  md: "h-10 px-5 text-[13.5px] rounded-full gap-2",
  lg: "h-11 px-6 text-[14px] rounded-full gap-2",
};

const COMPARE_SIZE: Record<ActionSize, string> = {
  sm: "h-8 px-3 text-[12px] rounded-full gap-1.5",
  md: "h-9 px-4 text-[13px] rounded-full gap-2",
  lg: "h-10 px-5 text-[13.5px] rounded-full gap-2",
};

const EVIDENCE_FACE_SIZE: Record<ActionSize, string> = {
  sm: "h-8 px-3.5 text-[12px] rounded-full gap-1.5",
  md: "h-9 px-4 text-[13px] rounded-full gap-1.5",
  lg: "h-10 px-5 text-[13.5px] rounded-full gap-2",
};

/**
 * ResearchButton — powered by Animate UI LiquidButton + animated Compass icon.
 * Liquid fill rises smoothly on hover with spring tap feedback and matte light/dark contrast.
 */
export function ResearchButton({
  href,
  onClick,
  type = "button",
  disabled = false,
  loading = false,
  size = "md",
  className,
  children,
  iconSize,
  ariaLabel,
  showIcon = true,
}: {
  href?: string;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  loading?: boolean;
  size?: ActionSize;
  className?: string;
  children: ReactNode;
  iconSize?: number;
  ariaLabel?: string;
  showIcon?: boolean;
}) {
  const resolvedIcon = iconSize ?? (size === "sm" ? 14 : 16);

  const sharedClasses = cn(
    "font-semibold tracking-[-0.01em] border border-[var(--ink)]/25 dark:border-white/25",
    "[--liquid-button-background-color:var(--btn-primary-bg)] [--liquid-button-color:var(--surface-elevated)]",
    "text-[var(--btn-primary-ink)] hover:text-[var(--ink)]",
    "shadow-[0_3px_0_rgba(0,0,0,0.28),0_6px_14px_rgba(0,0,0,0.14)] dark:shadow-[0_3px_0_rgba(255,255,255,0.22),0_6px_16px_rgba(0,0,0,0.45)]",
    "cursor-pointer select-none",
    RESEARCH_SIZE[size],
    className,
  );

  const inner = (
    <>
      {showIcon &&
        (loading ? (
          <Loader2
            className="shrink-0 motion-safe:animate-spin"
            style={{ width: resolvedIcon, height: resolvedIcon }}
            aria-hidden="true"
          />
        ) : (
          <Compass
            size={resolvedIcon}
            className="shrink-0"
            aria-hidden="true"
          />
        ))}
      <span>{children}</span>
    </>
  );

  const wrapperClass = className?.includes("sm:w-auto")
    ? "inline-flex w-full sm:w-auto"
    : className?.includes("w-full")
      ? "flex w-full"
      : "inline-flex";

  if (href) {
    return (
      <AnimateIcon animateOnHover className={wrapperClass}>
        <LiquidButton
          asChild
          delay="0.22s"
          fillHeight="3px"
          className={sharedClasses}
        >
          <Link href={href} aria-label={ariaLabel}>
            {inner}
          </Link>
        </LiquidButton>
      </AnimateIcon>
    );
  }

  return (
    <AnimateIcon animateOnHover className={wrapperClass}>
      <LiquidButton
        type={type}
        onClick={onClick}
        disabled={disabled || loading}
        delay="0.22s"
        fillHeight="3px"
        aria-label={ariaLabel}
        className={sharedClasses}
      >
        {inner}
      </LiquidButton>
    </AnimateIcon>
  );
}

/**
 * CompareButton — powered by Animate UI RippleButton + animated ChartColumn icon.
 * Emits a click-origin ripple with tactile spring press.
 */
export function CompareButton({
  href,
  onClick,
  type = "button",
  disabled = false,
  active = false,
  size = "md",
  className,
  children,
  iconSize,
  ariaLabel,
  showIcon = true,
}: {
  href?: string;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  active?: boolean;
  size?: ActionSize;
  className?: string;
  children?: ReactNode;
  iconSize?: number;
  ariaLabel?: string;
  showIcon?: boolean;
}) {
  const resolvedIcon = iconSize ?? (size === "sm" ? 14 : 15);

  const sharedClasses = cn(
    "relative inline-flex items-center justify-center overflow-hidden font-medium whitespace-nowrap cursor-pointer select-none outline-none transition-colors",
    "focus-visible:ring-2 focus-visible:ring-[var(--focus)]",
    "disabled:pointer-events-none disabled:opacity-50",
    active
      ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] border border-[var(--btn-primary-bg)] shadow-[0_2px_0_rgba(0,0,0,0.2)] dark:shadow-[0_2px_0_rgba(255,255,255,0.18)]"
      : "bg-[var(--surface-elevated)] text-[var(--ink)] border border-[var(--border)] hover:border-[var(--muted)] hover:bg-[var(--surface-hover)] shadow-[0_2px_0_var(--border)]",
    COMPARE_SIZE[size],
    className,
  );

  const rippleColor = active
    ? "rgba(128, 128, 128, 0.32)"
    : "rgba(128, 128, 128, 0.25)";

  const inner = (
    <>
      {showIcon && (
        <ChartColumn
          size={resolvedIcon}
          className="relative z-10 shrink-0"
          aria-hidden="true"
        />
      )}
      {children ? <span className="relative z-10">{children}</span> : null}
      <RippleButtonRipples color={rippleColor} scale={8} />
    </>
  );

  if (href) {
    return (
      <AnimateIcon animateOnHover className="inline-flex">
        <RippleButton asChild hoverScale={1} tapScale={0.97} className={sharedClasses}>
          <Link href={href} aria-label={ariaLabel}>
            {inner}
          </Link>
        </RippleButton>
      </AnimateIcon>
    );
  }

  return (
    <AnimateIcon animateOnHover className="inline-flex">
      <RippleButton
        type={type}
        onClick={onClick}
        disabled={disabled}
        hoverScale={1}
        tapScale={0.97}
        aria-label={ariaLabel}
        className={sharedClasses}
      >
        {inner}
      </RippleButton>
    </AnimateIcon>
  );
}

/**
 * EvidenceButton — powered by Animate UI FlipButton + animated BadgeCheck icon.
 * Performs a 3D vertical flip on hover to reveal its verification back face.
 */
export function EvidenceButton({
  href,
  onClick,
  type = "button",
  disabled = false,
  size = "sm",
  label = "Check source",
  backLabel = "Verify proof",
  className,
  ariaLabel,
  iconSize,
}: {
  href?: string;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  size?: ActionSize;
  label?: string;
  backLabel?: string;
  className?: string;
  ariaLabel?: string;
  iconSize?: number;
}) {
  const resolvedIcon = iconSize ?? (size === "sm" ? 14 : 15);
  const faceSize = EVIDENCE_FACE_SIZE[size];

  const faces = (
    <>
      <FlipButtonFront
        className={cn(
          "border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] font-medium whitespace-nowrap shadow-[0_2px_0_var(--border)]",
          faceSize,
        )}
      >
        <BadgeCheck size={resolvedIcon} className="shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </FlipButtonFront>
      <FlipButtonBack
        className={cn(
          "border border-[var(--btn-primary-bg)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] font-semibold whitespace-nowrap",
          faceSize,
        )}
      >
        <BadgeCheck size={resolvedIcon} className="shrink-0" aria-hidden="true" />
        <span>{backLabel}</span>
      </FlipButtonBack>
    </>
  );

  if (href) {
    return (
      <AnimateIcon animateOnHover className="inline-flex">
        <FlipButton
          asChild
          from="top"
          className={cn("cursor-pointer rounded-full", className)}
        >
          <Link href={href} aria-label={ariaLabel ?? `${label} — ${backLabel}`}>
            {faces}
          </Link>
        </FlipButton>
      </AnimateIcon>
    );
  }

  return (
    <AnimateIcon animateOnHover className="inline-flex">
      <FlipButton
        type={type}
        onClick={onClick}
        disabled={disabled}
        from="top"
        aria-label={ariaLabel ?? `${label} — ${backLabel}`}
        className={cn(
          "cursor-pointer rounded-full disabled:pointer-events-none disabled:opacity-50",
          className,
        )}
      >
        {faces}
      </FlipButton>
    </AnimateIcon>
  );
}
