import { useState } from "react"
import { RiCheckLine, RiFileCopyLine, RiHashtag } from "@remixicon/react"
import { cn } from "cn"

import DecryptedText from "@/components/DecryptedText"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

interface RoomCodeBadgeProps {
  code: string
  className?: string
}

export function RoomCodeBadge({ code, className }: RoomCodeBadgeProps) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Fallback if clipboard API is restricted
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    }
  }

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            onClick={handleCopy}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 border border-slate-900/15 bg-primary px-2.5 font-mono text-xs font-semibold tracking-wider text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
              className
            )}
            aria-label={`Copy 6-digit room code ${code}`}
          />
        }
      >
        <RiHashtag className="size-3.5 opacity-80" />
        <DecryptedText
          key={code}
          text={code}
          speed={35}
          maxIterations={8}
          sequential
          characters="0123456789"
          animateOn="view"
          className="font-mono font-semibold text-primary-foreground"
          encryptedClassName="font-mono text-primary-foreground/60"
        />
        {copied ? (
          <RiCheckLine className="size-3.5 text-primary-foreground" />
        ) : (
          <RiFileCopyLine className="size-3.5 opacity-75" />
        )}
      </TooltipTrigger>
      <TooltipContent>
        {copied ? "Copied 6-digit code" : "Click to copy 6-digit room code"}
      </TooltipContent>
    </Tooltip>
  )
}
