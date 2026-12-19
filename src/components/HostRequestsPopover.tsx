import { useState } from "react"
import {
  RiCheckLine,
  RiCloseLine,
  RiUserAddLine,
  RiUserReceived2Line,
} from "@remixicon/react"

import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { scopeService } from "@/lib/scopeService"
import type { JoinRequest } from "@/types/scope"

interface HostRequestsPopoverProps {
  roomId: string
  requests: JoinRequest[]
}

export function HostRequestsPopover({
  roomId,
  requests,
}: HostRequestsPopoverProps) {
  const [busyId, setBusyId] = useState<string | null>(null)

  const handleDecision = async (
    req: JoinRequest,
    decision: "approved" | "denied"
  ) => {
    setBusyId(req.id)
    try {
      await scopeService.respondToJoinRequest(roomId, req, decision)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            size="sm"
            className="relative bg-background"
          />
        }
      >
        <RiUserReceived2Line data-icon="inline-start" />
        Requests
        {requests.length > 0 && (
          <span className="ml-1 inline-flex size-4 items-center justify-center rounded-full bg-amber-500 font-mono text-[10px] font-bold text-slate-950">
            {requests.length}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-3">
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="font-heading text-xs font-bold text-foreground">
              Join Requests
            </span>
            {scopeService.simulateJoinRequest && (
              <button
                type="button"
                onClick={() => scopeService.simulateJoinRequest?.(roomId)}
                className="inline-flex items-center gap-1 font-mono text-[10px] text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                <RiUserAddLine className="size-3" />
                Simulate
              </button>
            )}
          </div>

          {requests.length === 0 ? (
            <p className="font-sans text-xs text-muted-foreground">
              No pending requests. Users searching this Partially Public room
              will appear here for your approval.
            </p>
          ) : (
            <div className="flex flex-col divide-y divide-border border border-border">
              {requests.map((req) => (
                <div
                  key={req.id}
                  className="flex items-center justify-between gap-2 bg-background p-2.5"
                >
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate text-xs font-semibold text-foreground">
                      {req.displayName}
                    </span>
                    <span className="truncate font-mono text-[10px] text-muted-foreground">
                      @{req.username}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      size="icon-xs"
                      variant="default"
                      disabled={busyId === req.id}
                      onClick={() => handleDecision(req, "approved")}
                      aria-label={`Approve ${req.displayName}`}
                    >
                      <RiCheckLine />
                    </Button>
                    <Button
                      size="icon-xs"
                      variant="outline"
                      disabled={busyId === req.id}
                      onClick={() => handleDecision(req, "denied")}
                      aria-label={`Deny ${req.displayName}`}
                    >
                      <RiCloseLine />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
