"use client";

import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "motion/react";
import React, {
  type ComponentPropsWithoutRef,
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";

import { cn } from "@/lib/utils";

const inputWrapperClassName = cn(
  "relative w-full rounded-2xl border border-[var(--border)] bg-[var(--input-bg)] px-4 py-3 transition-all",
  "focus-within:border-[var(--ink)]/55 focus-within:ring-2 focus-within:ring-[var(--ink)]/10",
);

const inputClassName =
  "w-full border-0 bg-transparent text-[var(--ink)] outline-none focus:outline-none focus-visible:outline-none ring-0 focus:ring-0 placeholder:text-[var(--muted)] disabled:cursor-not-allowed disabled:opacity-50";

export type InputFieldProps = ComponentPropsWithoutRef<"input"> & {
  wrapperClassName?: string;
};

export type SmoothInputType = "text" | "password" | "search";

export type SmoothInputProps = Omit<InputFieldProps, "type"> & {
  type?: SmoothInputType;
  caretClassName?: string;
  springConfig?: {
    stiffness: number;
    damping: number;
    mass: number;
  };
};

const DEFAULT_SPRING = {
  stiffness: 500,
  damping: 30,
  mass: 0.5,
};

function getPasswordChar(): string {
  if (typeof navigator === "undefined") return "\u2022";
  return navigator.userAgent.match(/firefox|fxios/i) ? "\u25CF" : "\u2022";
}

const NormalInput = forwardRef<HTMLInputElement, InputFieldProps>(
  ({ className, wrapperClassName, ...props }, ref) => {
    return (
      <div className={cn(inputWrapperClassName, wrapperClassName)}>
        <input ref={ref} className={cn(inputClassName, className)} {...props} />
      </div>
    );
  },
);
NormalInput.displayName = "NormalInput";

const SmoothInput = forwardRef<HTMLInputElement, SmoothInputProps>(
  (
    {
      className,
      wrapperClassName,
      caretClassName,
      value,
      defaultValue,
      onChange,
      onFocus,
      onBlur,
      type = "text",
      placeholder,
      style,
      springConfig = DEFAULT_SPRING,
      ...props
    },
    forwardedRef,
  ) => {
    const [internalValue, setInternalValue] = useState(
      defaultValue !== undefined ? String(defaultValue) : "",
    );
    const caretX = useMotionValue(0);
    const caretOpacity = useMotionValue(0);
    const containerRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const measureRef = useRef<HTMLSpanElement>(null);
    const prefersReducedMotion = useReducedMotion();

    useImperativeHandle(forwardedRef, () => inputRef.current as HTMLInputElement);

    const isControlled = value !== undefined;
    const inputValue = isControlled ? String(value) : internalValue;

    const springCaretX = useSpring(
      caretX,
      prefersReducedMotion
        ? { stiffness: 10000, damping: 100, mass: 0.1 }
        : springConfig,
    );

    const syncMeasureSpan = useCallback(() => {
      const input = inputRef.current;
      const measureSpan = measureRef.current;
      if (!input || !measureSpan) return;

      const styles = window.getComputedStyle(input);
      const isPassword = input.type === "password";
      const passwordChar = getPasswordChar();

      let fontSize = styles.fontSize;
      if (
        passwordChar === "\u2022" &&
        isPassword &&
        typeof navigator !== "undefined" &&
        !navigator.userAgent.match(/chrome|chromium|crios/i)
      ) {
        fontSize = `${parseFloat(fontSize) + 6.25}px`;
      }

      measureSpan.style.font = `${styles.fontStyle} ${styles.fontWeight} ${fontSize} ${styles.fontFamily}`;
      measureSpan.style.letterSpacing = styles.letterSpacing;
      measureSpan.style.fontFeatureSettings = styles.fontFeatureSettings;
      measureSpan.style.fontVariationSettings = styles.fontVariationSettings;
    }, []);

    const measurePrefixWidth = useCallback(
      (text: string) => {
        const input = inputRef.current;
        const measureSpan = measureRef.current;
        if (!input || !measureSpan) return null;

        syncMeasureSpan();
        measureSpan.textContent = text;

        const paddingLeft =
          parseFloat(window.getComputedStyle(input).paddingLeft) || 0;

        return text.length > 0
          ? measureSpan.offsetWidth + paddingLeft
          : paddingLeft - 1;
      },
      [syncMeasureSpan],
    );

    const scrollCaretIntoView = useCallback(
      (target: HTMLInputElement, absoluteWidth: number) => {
        const styles = window.getComputedStyle(target);
        const paddingLeft = parseFloat(styles.paddingLeft) || 0;
        const paddingRight = parseFloat(styles.paddingRight) || 0;
        const maxScroll = Math.max(0, target.scrollWidth - target.clientWidth);
        const visibleRight =
          target.scrollLeft + target.clientWidth - paddingRight;
        const visibleLeft = target.scrollLeft + paddingLeft;

        if (absoluteWidth > visibleRight) {
          target.scrollLeft = Math.min(
            absoluteWidth - target.clientWidth + paddingRight,
            maxScroll,
          );
          return;
        }

        if (absoluteWidth < visibleLeft) {
          target.scrollLeft = Math.max(0, absoluteWidth - paddingLeft);
        }
      },
      [],
    );

    const getCaretIndex = useCallback((target: HTMLInputElement) => {
      const selectionStart = target.selectionStart ?? 0;
      const selectionEnd = target.selectionEnd ?? 0;

      if (selectionStart === selectionEnd) {
        return selectionStart;
      }

      return target.selectionDirection === "backward"
        ? selectionStart
        : selectionEnd;
    }, []);

    const updateCaretFromInput = useCallback(
      (target: HTMLInputElement) => {
        const selectionStart = target.selectionStart ?? 0;
        const selectionEnd = target.selectionEnd ?? 0;
        const hasSelection = selectionStart !== selectionEnd;
        const caretIndex = getCaretIndex(target);
        const isPassword = target.type === "password";
        const passwordChar = getPasswordChar();
        const textBeforeCaret = isPassword
          ? passwordChar.repeat(caretIndex)
          : target.value.slice(0, caretIndex);

        const absoluteWidth = measurePrefixWidth(textBeforeCaret);
        if (absoluteWidth === null) return;

        scrollCaretIntoView(target, absoluteWidth);

        const styles = window.getComputedStyle(target);
        const paddingLeft = parseFloat(styles.paddingLeft) || 0;
        const paddingRight = parseFloat(styles.paddingRight) || 0;
        const caretPosition = absoluteWidth - target.scrollLeft;
        const minX = paddingLeft - 1;
        const maxX = target.clientWidth - paddingRight;
        const isCaretVisible =
          caretPosition >= minX && caretPosition <= maxX + 1;

        caretX.set(Math.max(minX, Math.min(caretPosition, maxX)));

        if (!isCaretVisible || hasSelection) {
          caretOpacity.set(0);
          return;
        }

        caretOpacity.set(1);
      },
      [caretOpacity, caretX, getCaretIndex, measurePrefixWidth, scrollCaretIntoView],
    );

    const updateCaretRef = useRef(updateCaretFromInput);
    updateCaretRef.current = updateCaretFromInput;
    const caretOpacityRef = useRef(caretOpacity);
    caretOpacityRef.current = caretOpacity;

    useEffect(() => {
      const input = inputRef.current;
      if (input && document.activeElement === input) {
        updateCaretRef.current(input);
      }
    }, [inputValue, type]);

    useEffect(() => {
      const input = inputRef.current;
      const container = containerRef.current;
      if (!input || !container) return;

      const updateCaretIfFocused = () => {
        if (document.activeElement === input) {
          updateCaretRef.current(input);
        }
      };

      const handleSelectionChange = () => {
        if (document.activeElement !== input) return;

        requestAnimationFrame(() => {
          if (document.activeElement === input) {
            updateCaretRef.current(input);
          }
        });
      };

      document.addEventListener("selectionchange", handleSelectionChange);
      if (typeof document.fonts !== "undefined") {
        document.fonts.addEventListener("loadingdone", updateCaretIfFocused);
        void document.fonts.ready.then(updateCaretIfFocused);
      }
      input.addEventListener("scroll", updateCaretIfFocused);

      const resizeObserver = new ResizeObserver(updateCaretIfFocused);
      resizeObserver.observe(container);

      updateCaretIfFocused();

      return () => {
        document.removeEventListener("selectionchange", handleSelectionChange);
        if (typeof document.fonts !== "undefined") {
          document.fonts.removeEventListener("loadingdone", updateCaretIfFocused);
        }
        input.removeEventListener("scroll", updateCaretIfFocused);
        resizeObserver.disconnect();
      };
    }, []);

    return (
      <div className={cn(inputWrapperClassName, wrapperClassName)}>
        <div
          ref={containerRef}
          className="relative grid grid-cols-1 p-0"
          style={{ caretColor: "transparent" }}
        >
          <input
            {...props}
            data-smooth-input="true"
            ref={inputRef}
            type={type}
            placeholder={placeholder}
            className={cn(
              inputClassName,
              "col-start-1 col-end-2 row-start-1 row-end-2 text-[14.5px] leading-[1.45]",
              className,
            )}
            style={style}
            value={inputValue}
            onFocus={(e) => {
              onFocus?.(e);
              requestAnimationFrame(() => {
                updateCaretRef.current(e.target);
              });
            }}
            onChange={(e) => {
              if (!isControlled) setInternalValue(e.target.value);
              onChange?.(e);
              requestAnimationFrame(() => {
                updateCaretRef.current(e.target);
              });
            }}
            onBlur={(e) => {
              caretOpacityRef.current.set(0);
              onBlur?.(e);
            }}
          />
          <span
            ref={measureRef}
            aria-hidden
            className="pointer-events-none invisible absolute top-0 left-0 whitespace-pre"
          />
          <motion.div
            aria-hidden="true"
            className={cn(
              "bg-[var(--ink)] pointer-events-none col-start-1 col-end-2 row-start-1 row-end-2 h-[1.1em] w-[2px] rounded-full self-center",
              caretClassName,
            )}
            style={{ x: springCaretX, opacity: caretOpacity }}
          />
        </div>
      </div>
    );
  },
);
SmoothInput.displayName = "SmoothInput";

export { NormalInput, SmoothInput };
