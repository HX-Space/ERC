"use client";

import { useRef, useState } from "react";
import { motion, type HTMLMotionProps } from "framer-motion";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/format";

type Variant = "primary" | "ghost" | "danger" | "ai" | "default";

const styles: Record<Variant, string> = {
  primary: "border-transparent bg-primary text-primary-ink hover:opacity-90",
  ghost: "border-transparent bg-transparent text-ink hover:bg-surface-2",
  danger: "border-line-2 bg-surface text-risk hover:border-risk/40 hover:bg-risk-soft",
  ai: "border-line-2 bg-surface text-ai hover:bg-ai-soft",
  default: "border-line-2 bg-surface text-ink hover:bg-surface-2",
};

type ButtonProps = HTMLMotionProps<"button"> & {
  variant?: Variant;
  size?: "sm" | "md";
  /** Shows a spinner and blocks clicks. Set it for work the button starts but does not await. */
  loading?: boolean;
};

/**
 * When onClick returns a promise (an async save), the button shows a spinner, greys out and
 * ignores further clicks until it settles, so an action never runs twice.
 */
export function Button({
  className,
  variant = "default",
  size = "md",
  loading = false,
  disabled,
  onClick,
  children,
  ...props
}: ButtonProps) {
  const [running, setRunning] = useState(false);
  const lock = useRef(false);
  const busy = loading || running;

  return (
    <motion.button
      whileTap={busy || disabled ? undefined : { scale: 0.97 }}
      transition={{ duration: 0.12 }}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      onClick={(e) => {
        if (lock.current || busy) return;
        const result: unknown = onClick?.(e);
        if (result instanceof Promise) {
          lock.current = true;
          setRunning(true);
          result.finally(() => {
            lock.current = false;
            setRunning(false);
          });
        }
      }}
      className={cn(
        "inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-sm)] border px-3.5 text-[13px] font-medium whitespace-nowrap outline-none transition-[background-color,border-color,opacity] duration-150 disabled:cursor-not-allowed disabled:opacity-50 disabled:saturate-0 [&_svg]:size-4 aria-busy:[&>svg:not(.animate-spin)]:hidden",
        styles[variant],
        size === "sm" && "h-8 px-2.5 text-[13px]",
        className,
      )}
      {...props}
    >
      {busy ? <Loader2 className="animate-spin" aria-hidden /> : null}
      {children as React.ReactNode}
    </motion.button>
  );
}
