import { useState, type FormEvent } from "react"
import { RiAddLine } from "@remixicon/react"
import { cn } from "cn"

import { VisibilityBadge } from "@/components/VisibilityBadge"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { scopeService } from "@/lib/scopeService"
import type { Room, RoomVisibility, UserProfile } from "@/types/scope"

interface CreateRoomDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  user: UserProfile
  onCreated: (room: Room) => void
}

const VISIBILITY_OPTIONS: Array<{
  value: RoomVisibility
  title: string
  description: string
}> = [
  {
    value: "public",
    title: "Public",
    description: "Searchable by name. Anyone can join and start talking immediately.",
  },
  {
    value: "partial",
    title: "Partially Public",
    description: "Visible in search, but requires your approval as host before joining.",
  },
  {
    value: "private",
    title: "Private",
    description: "Hidden from search. Only reachable by entering the 6-digit room code.",
  },
]

export function CreateRoomDialog({
  open,
  onOpenChange,
  user,
  onCreated,
}: CreateRoomDialogProps) {
  const [name, setName] = useState("")
  const [visibility, setVisibility] = useState<RoomVisibility>("public")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError("Naming the room is required.")
      return
    }
    setError(null)
    setBusy(true)
    try {
      const room = await scopeService.createRoom({
        name,
        visibility,
        host: user,
      })
      setName("")
      setVisibility("public")
      onCreated(room)
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create room.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-heading text-base font-bold">
            Create a chat room
          </DialogTitle>
          <DialogDescription className="font-sans">
            A unique 6-digit code will be generated automatically. Messages
            stay for 7 days.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="room-name">
                Room Name <span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                id="room-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Weekend Study Group"
                maxLength={48}
                required
                autoFocus
              />
            </Field>

            <Field>
              <FieldLabel>Room Visibility</FieldLabel>
              <div className="flex flex-col gap-2">
                {VISIBILITY_OPTIONS.map((opt) => {
                  const selected = visibility === opt.value
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setVisibility(opt.value)}
                      className={cn(
                        "flex flex-col gap-1 border p-3 text-left transition-colors",
                        selected
                          ? "border-foreground bg-mist-surface"
                          : "border-border bg-background hover:bg-mist-surface/60"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground">
                          {opt.title}
                        </span>
                        <VisibilityBadge visibility={opt.value} />
                      </div>
                      <p className="font-sans text-[11px] leading-relaxed text-muted-foreground">
                        {opt.description}
                      </p>
                    </button>
                  )
                })}
              </div>
            </Field>
          </FieldGroup>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy} className="font-semibold">
              <RiAddLine data-icon="inline-start" />
              {busy ? "Creating..." : "Create Room"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
