"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { motion } from "framer-motion";
import { cn } from "@/lib/format";
import { useT } from "@/components/i18n/lang";

export function ThemeToggle({
  className,
}: {
  className?: string;
}) {
  const { resolvedTheme, setTheme } = useTheme();
  const t = useT();
  // The server cannot know the theme, so until the page is running in the browser the label
  // stays neutral and CSS (the .dark class next-themes sets before paint) picks the icon.
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const dark = resolvedTheme === "dark";

  return (
    <motion.button
      whileTap={{ scale: 0.94 }}
      type="button"
      aria-label={
        !mounted
          ? t("Switch theme", "تبديل المظهر")
          : dark
            ? t("Switch to light theme", "التبديل إلى المظهر الفاتح")
            : t("Switch to dark theme", "التبديل إلى المظهر الداكن")
      }
      className={cn(
        "inline-flex size-8 cursor-pointer items-center justify-center rounded-[6px] text-muted outline-none transition-colors hover:bg-active hover:text-ink",
        className,
      )}
      onClick={() => setTheme(dark ? "light" : "dark")}
    >
      <Sun className="hidden size-4 [.dark_&]:block" strokeWidth={1.6} aria-hidden />
      <Moon className="size-4 [.dark_&]:hidden" strokeWidth={1.6} aria-hidden />
    </motion.button>
  );
}

const noop = () => () => {};
