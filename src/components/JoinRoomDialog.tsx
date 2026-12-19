import { useEffect, useState, type FormEvent } from "react"
import {
  RiCheckLine,
  RiHashtag,
  RiSearchLine,
  RiUserAddLine,
  RiUserLine,
} from "@remixicon/react"

import { VisibilityBadge } from "@/components/VisibilityBadge"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { isValidSixDigitCode } from "@/lib/format"
import { scopeService } from "@/lib/scopeService"
import type { Room, UserProfile } from "@/types/scope"

interface JoinRoomDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  user: UserProfile
  joinedRoomIds: Set<string>
  onJoined: (room: Room) => void
}

export function JoinRoomDialog({
  open,
  onOpenChange,
  user,
  joinedRoomIds,
  onJoined,
}: JoinRoomDialogProps) {
  const [tab, setTab] = useState<"search" | "code">("search")
  const [code, setCode] = useState("")
  const [searchTerm, setSearchTerm] = useState("")
  const [results, setResults] = useState<Room[]>([])
  const [searching, setSearching] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    if (!open || tab !== "search") return
    let active = true
    setSearching(true)
    const timer = window.setTimeout(async () => {
      try {
        const list = await scopeService.searchRooms(searchTerm)
        if (active) setResults(list)
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Search failed.")
        }
      } finally {
        if (active) setSearching(false)
      }
    }, 150)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [open, tab, searchTerm])

  const handleJoinByCode = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setNotice(null)

    const cleaned = code.replace(/\D/g, "").slice(0, 6)
    if (!isValidSixDigitCode(cleaned)) {
      setError("Enter a 6-digit numeric room code.")
      return
    }

    setBusyId("code")
    try {
      const res = await scopeService.joinRoomByCode(cleaned, user)
      if (res.status === "requested") {
        setNotice(
          `Join request sent to ${res.room.hostName} for "${res.room.name}". You'll appear in the room once approved.`
        )
      } else {
        setCode("")
        onJoined(res.room)
        onOpenChange(false)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join room.")
    } finally {
      setBusyId(null)
    }
  }

  const handleSelectRoom = async (room: Room) => {
    setError(null)
    setNotice(null)
    setBusyId(room.id)
    try {
      const res = await scopeService.requestOrJoinRoom(room.id, user)
      if (res.status === "requested") {
        setNotice(
          `Request sent to ${room.hostName} to join "${room.name}".`
        )
      } else {
        onJoined(res.room)
        onOpenChange(false)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed.")
    } finally {
      setBusyId(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-heading text-base font-bold">
            Join or discover rooms
          </DialogTitle>
          <DialogDescription className="font-sans">
            Search Public and Partially Public rooms by name, or enter a 6-digit
            code to unlock any room including Private ones.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {notice && (
          <Alert>
            <RiCheckLine className="size-4" />
            <AlertDescription>{notice}</AlertDescription>
          </Alert>
        )}

        <Tabs
          value={tab}
          onValueChange={(v) => {
            setTab(v as "search" | "code")
            setError(null)
            setNotice(null)
          }}
        >
          <TabsList className="w-full">
            <TabsTrigger value="search">
              <RiSearchLine data-icon="inline-start" />
              Search Rooms
            </TabsTrigger>
            <TabsTrigger value="code">
              <RiHashtag data-icon="inline-start" />
              Enter 6-Digit Code
            </TabsTrigger>
          </TabsList>

          <TabsContent value="search" className="mt-3 flex flex-col gap-3">
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search rooms by name..."
              autoFocus
            />

            <ScrollArea className="h-64 border border-border bg-mist-surface/40">
              <div className="flex flex-col divide-y divide-border">
                {searching ? (
                  <div className="p-6 text-center text-xs text-muted-foreground">
                    Searching rooms...
                  </div>
                ) : results.length === 0 ? (
                  <div className="flex flex-col items-center gap-1 p-8 text-center">
                    <span className="text-xs font-medium text-foreground">
                      No matching rooms found
                    </span>
                    <span className="font-sans text-[11px] text-muted-foreground">
                      Private rooms are hidden from search—use their 6-digit
                      code instead.
                    </span>
                  </div>
                ) : (
                  results.map((room) => {
                    const isMember = joinedRoomIds.has(room.id)
                    const isPartial = room.visibility === "partial"
                    return (
                      <div
                        key={room.id}
                        className="flex items-center justify-between gap-3 bg-background p-3 transition-colors hover:bg-mist-surface/70"
                      >
                        <div className="flex min-w-0 flex-col gap-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-heading text-xs font-bold text-foreground">
                              {room.name}
                            </span>
                            <VisibilityBadge
                              visibility={room.visibility}
                              compact
                            />
                          </div>
                          <div className="flex items-center gap-3 font-mono text-[10px] text-muted-foreground">
                            <span>Host: {room.hostName}</span>
                            <span className="inline-flex items-center gap-1">
                              <RiUserLine className="size-3" />
                              {room.memberIds.length}
                            </span>
                          </div>
                        </div>

                        {isMember ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              onJoined(room)
                              onOpenChange(false)
                            }}
                          >
                            Open
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant={isPartial ? "outline" : "default"}
                            disabled={busyId === room.id}
                            onClick={() => handleSelectRoom(room)}
                          >
                            <RiUserAddLine data-icon="inline-start" />
                            {busyId === room.id
                              ? "..."
                              : isPartial
                                ? "Request"
                                : "Join"}
                          </Button>
                        )}
                      </div>
                    )
                  })
                )}
              </div>
            </ScrollArea>
          </TabsContent>

          <TabsContent value="code" className="mt-3">
            <form onSubmit={handleJoinByCode} className="flex flex-col gap-4">
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="join-code">6-Digit Room Code</FieldLabel>
                  <Input
                    id="join-code"
                    inputMode="numeric"
                    maxLength={6}
                    value={code}
                    onChange={(e) =>
                      setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    placeholder="482910"
                    className="h-11 font-mono text-lg tracking-[0.28em]"
                    autoFocus
                  />
                  <FieldDescription>
                    Works for Public, Partially Public (requests host approval),
                    and Private rooms.
                    {scopeService.mode === "local" && (
                      <>
                        {" "}
                        Try Private demo code{" "}
                        <strong className="text-foreground">905317</strong>.
                      </>
                    )}
                  </FieldDescription>
                </Field>
              </FieldGroup>

              <Button
                type="submit"
                disabled={busyId === "code" || code.length !== 6}
                className="h-9 w-full font-semibold"
              >
                {busyId === "code" ? "Joining..." : "Join with Code"}
              </Button>
            </form>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
