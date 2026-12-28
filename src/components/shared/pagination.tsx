"use client"

import { ChevronLeft, ChevronRight } from "lucide-react"
import { useRef } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface PaginationProps {
  page: number
  totalPages: number
  onPageChange: (page: number) => void
  className?: string
}

export function Pagination({ page, totalPages, onPageChange, className }: PaginationProps) {
  const nav = useRef<HTMLElement>(null)
  if (totalPages <= 1) return null

  // The page scrolls inside <main>, not the window.
  const go = (next: number) => {
    onPageChange(next)
    nav.current?.closest("main")?.scrollTo({ top: 0 })
  }

  const pages = getPageNumbers(page, totalPages)

  return (
    <nav ref={nav} aria-label="Pages" className={cn("flex items-center justify-center gap-1 pt-4", className)}>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => go(page - 1)}
        disabled={page === 0}
        aria-label="Previous page"
        className="size-11 rounded-full"
      >
        <ChevronLeft className="h-4 w-4" />
      </Button>

      {pages.map((p, i) =>
        p === "..." ? (
          <span key={`ellipsis-${i}`} className="px-2 text-sm text-muted-foreground">
            …
          </span>
        ) : (
          <Button
            key={p}
            variant={p === page ? "secondary" : "ghost"}
            size="sm"
            onClick={() => go(p)}
            className="h-11 min-w-11 rounded-full font-semibold tabular-nums"
            aria-label={`Page ${p + 1}`}
            aria-current={p === page ? "page" : undefined}
          >
            {p + 1}
          </Button>
        ),
      )}

      <Button
        variant="ghost"
        size="icon"
        onClick={() => go(page + 1)}
        disabled={page >= totalPages - 1}
        aria-label="Next page"
        className="size-11 rounded-full"
      >
        <ChevronRight className="h-4 w-4" />
      </Button>
    </nav>
  )
}

function getPageNumbers(current: number, total: number): (number | "...")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i)

  const pages: (number | "...")[] = [0]

  if (current > 2) pages.push("...")

  const start = Math.max(1, current - 1)
  const end = Math.min(total - 2, current + 1)

  for (let i = start; i <= end; i++) pages.push(i)

  if (current < total - 3) pages.push("...")

  pages.push(total - 1)
  return pages
}
