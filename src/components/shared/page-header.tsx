import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface PageHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  /** The page's one main action, or its search box. */
  actions?: ReactNode;
  className?: string;
}

/** The top of a page that isn't about one cover: a big title that scrolls away. */
export function PageHeader({
  title,
  description,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <header
      className={cn(
        "flex flex-col gap-5 pt-4 md:flex-row md:items-end md:justify-between md:gap-8 lg:pt-8",
        className,
      )}
    >
      <div className="min-w-0">
        <h1 className="break-words text-[2.125rem] font-black leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
          {title}
        </h1>
        {description && (
          <p className="mt-2 text-[0.9375rem] text-muted-foreground lg:text-base">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex w-full shrink-0 items-center gap-2.5 md:w-auto">
          {actions}
        </div>
      )}
    </header>
  );
}
