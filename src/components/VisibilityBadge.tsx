import { cn } from "cn"
import type { RoomVisibility } from "@/types/scope"

interface VisibilityBadgeProps {
  visibility: RoomVisibility
  compact?: boolean
  className?: string
}

export function VisibilityBadge({
  visibility,
  compact = false,
  className,
}: VisibilityBadgeProps) {
  if (visibility === "public") {
    return (
      <span
        className={cn(
          "inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/80 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300",
          className
        )}
      >
        {compact ? "Public" : "Public"}
      </span>
    )
  }

  if (visibility === "partial") {
    return (
      <span
        className={cn(
          "inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white/80 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300",
          className
        )}
      >
        <span
          className="size-1.5 shrink-0 rounded-full bg-amber-500"
          aria-hidden="true"
        />
        {compact ? "Partial" : "Partially Public"}
      </span>
    )
  }

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50/80 px-2 py-0.5 font-mono text-[10px] font-medium text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300",
        className
      )}
    >
      {compact ? "Private" : "Private"}
    </span>
  )
}
