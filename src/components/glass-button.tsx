import type { ButtonHTMLAttributes, Ref } from "react";
import { cn } from "@/lib/utils";

interface GlassButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Always needed: these buttons only show an icon. */
  "aria-label": string;
  /** Solid in the cover's accent colour, for the main action or an "on" state. */
  filled?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

/** Round glass control; 48px unless a size is given in className. */
export function GlassButton({
  filled = false,
  className,
  ref,
  ...props
}: GlassButtonProps) {
  return (
    <button
      ref={ref}
      type="button"
      title={props["aria-label"]}
      data-filled={filled}
      className={cn(
        "glass-control springy flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--art-accent)] outline-none focus-visible:ring-2 focus-visible:ring-white disabled:cursor-default disabled:opacity-45 [&_svg]:size-[1.375rem]",
        className,
      )}
      {...props}
    />
  );
}
