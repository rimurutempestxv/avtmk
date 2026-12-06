import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[16px] text-[14px] font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
  {
    variants: {
      variant: {
        default:
          "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] border border-[var(--btn-primary-bg)] hover:opacity-90 active:scale-[0.99]",
        secondary:
          "bg-[var(--surface-muted)] text-[var(--ink)] border border-[var(--border-soft)] hover:bg-[var(--surface-hover)]",
        outline:
          "bg-[var(--surface)] text-[var(--ink)] border border-[var(--border)] hover:bg-[var(--surface-muted)]",
        ghost:
          "bg-transparent text-[var(--muted-dark)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] border border-transparent",
        destructive:
          "bg-[#c94a5a] text-white border border-[#c94a5a] hover:bg-[#b53d4c]",
      },
      size: {
        default: "min-h-[42px] px-4 py-2.5",
        sm: "min-h-[34px] rounded-[12px] px-3 py-1.5 text-[13px]",
        lg: "min-h-[48px] rounded-[18px] px-6 py-3 text-[15px]",
        icon: "h-10 w-10 rounded-[14px] p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
