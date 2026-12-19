import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react"
import { AnimatePresence, motion } from "motion/react"
import {
  RiAddLine,
  RiAttachment2,
  RiCloseLine,
  RiCompass3Line,
  RiDownloadLine,
  RiFileTextLine,
  RiGroupLine,
  RiLogoutBoxLine,
  RiMenuLine,
  RiMore2Fill,
  RiSendPlane2Fill,
  RiSettings3Line,
  RiTimeLine,
  RiUploadCloud2Line,
} from "@remixicon/react"
import { cn } from "cn"

import { AccountSettingsDialog } from "@/components/AccountSettingsDialog"
import { CreateRoomDialog } from "@/components/CreateRoomDialog"
import { HostRequestsPopover } from "@/components/HostRequestsPopover"
import { JoinRoomDialog } from "@/components/JoinRoomDialog"
import { RoomCodeBadge } from "@/components/RoomCodeBadge"
import { VisibilityBadge } from "@/components/VisibilityBadge"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Progress } from "@/components/ui/progress"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  formatBytes,
  formatMessageTime,
  formatTimeRemaining,
  getInitials,
} from "@/lib/format"
import { scopeService } from "@/lib/scopeService"
import {
  WEEKLY_UPLOAD_LIMIT_BYTES,
  type ChatMessage,
  type JoinRequest,
  type Room,
  type RoomVisibility,
  type UserProfile,
  type WeeklyQuota,
} from "@/types/scope"

interface ChatWorkspaceProps {
  user: UserProfile
  onUserUpdated: (user: UserProfile) => void
}

const EMPTY_QUOTA: WeeklyQuota = {
  usedBytes: 0,
  limitBytes: WEEKLY_UPLOAD_LIMIT_BYTES,
  remainingBytes: WEEKLY_UPLOAD_LIMIT_BYTES,
  percentUsed: 0,
  activeUploads: [],
}

export function ChatWorkspace({ user, onUserUpdated }: ChatWorkspaceProps) {
  const [rooms, setRooms] = useState<Room[]>([])
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [joinRequests, setJoinRequests] = useState<JoinRequest[]>([])
  const [quota, setQuota] = useState<WeeklyQuota>(EMPTY_QUOTA)

  // Composer state
  const [draft, setDraft] = useState("")
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [uploadProgress, setUploadProgress] = useState<number | null>(null)
  const [composerError, setComposerError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  // Dialogs & mobile drawer
  const [createOpen, setCreateOpen] = useState(false)
  const [joinOpen, setJoinOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const messagesEndRef = useRef<HTMLDivElement | null>(null)

  // Subscribe to user's joined rooms
  useEffect(() => {
    const unsub = scopeService.subscribeUserRooms(user.uid, (nextRooms) => {
      setRooms(nextRooms)
      setActiveRoomId((current) => {
        if (current && nextRooms.some((r) => r.id === current)) return current
        return nextRooms[0]?.id ?? null
      })
    })
    return unsub
  }, [user.uid])

  // Subscribe to user's rolling 7-day 50MB upload quota
  useEffect(() => {
    return scopeService.subscribeWeeklyQuota(user.uid, setQuota)
  }, [user.uid])

  const activeRoom = useMemo(
    () => rooms.find((r) => r.id === activeRoomId) ?? null,
    [rooms, activeRoomId]
  )

  const isHost = Boolean(activeRoom && activeRoom.hostId === user.uid)

  // Subscribe to active room messages (already filtered for expiresAt > now)
  useEffect(() => {
    if (!activeRoomId) {
      setMessages([])
      return
    }
    return scopeService.subscribeMessages(activeRoomId, setMessages)
  }, [activeRoomId])

  // Subscribe to pending join requests if current user is the host
  useEffect(() => {
    if (!activeRoomId || !isHost) {
      setJoinRequests([])
      return
    }
    return scopeService.subscribeRoomJoinRequests(activeRoomId, setJoinRequests)
  }, [activeRoomId, isHost])

  // Auto-scroll to newest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages.length, activeRoomId])

  const joinedRoomIds = useMemo(() => new Set(rooms.map((r) => r.id)), [rooms])

  const handleFilePick = (e: ChangeEvent<HTMLInputElement>) => {
    setComposerError(null)
    const file = e.target.files?.[0]
    if (!file) return

    if (file.size > quota.remainingBytes) {
      setComposerError(
        `Cannot attach "${file.name}" (${formatBytes(file.size)}). Only ${formatBytes(quota.remainingBytes)} remaining in your 50 MB weekly limit.`
      )
      e.target.value = ""
      return
    }

    setPendingFile(file)
    e.target.value = ""
  }

  const handleSend = async (e?: FormEvent) => {
    e?.preventDefault()
    if (!activeRoom) return
    const text = draft.trim()
    if (!text && !pendingFile) return

    setComposerError(null)
    setSending(true)

    try {
      let attachment = null
      if (pendingFile) {
        setUploadProgress(5)
        attachment = await scopeService.uploadFile({
          roomId: activeRoom.id,
          user,
          file: pendingFile,
          onProgress: (pct) => setUploadProgress(pct),
        })
      }

      await scopeService.sendMessage({
        roomId: activeRoom.id,
        sender: user,
        text,
        attachment,
      })

      setDraft("")
      setPendingFile(null)
      setUploadProgress(null)
    } catch (err) {
      setComposerError(
        err instanceof Error ? err.message : "Failed to send message."
      )
      setUploadProgress(null)
    } finally {
      setSending(false)
    }
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      void handleSend()
    }
  }

  const handleVisibilityChange = async (visibility: RoomVisibility) => {
    if (!activeRoom || !isHost) return
    try {
      await scopeService.updateRoomVisibility(
        activeRoom.id,
        visibility,
        user.uid
      )
    } catch (err) {
      setComposerError(
        err instanceof Error ? err.message : "Could not update room visibility."
      )
    }
  }

  const handleLeaveRoom = async () => {
    if (!activeRoom) return
    await scopeService.leaveRoom(activeRoom.id, user.uid)
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-mist-surface text-sidebar-foreground">
      {/* Brand header */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex size-6 items-center justify-center bg-primary font-heading text-xs font-bold text-primary-foreground">
            S
          </span>
          <span className="font-heading text-base font-bold tracking-tight text-foreground">
            Scope
          </span>
        </div>
        {scopeService.mode === "local" && (
          <span className="border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            Preview
          </span>
        )}
      </div>

      {/* Primary actions (10% Lime reserved for Create Room) */}
      <div className="flex shrink-0 flex-col gap-2 border-b border-border p-3">
        <Button
          type="button"
          onClick={() => {
            setCreateOpen(true)
            setMobileNavOpen(false)
          }}
          className="h-9 w-full justify-center font-semibold"
        >
          <RiAddLine data-icon="inline-start" />
          Create Room
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setJoinOpen(true)
            setMobileNavOpen(false)
          }}
          className="h-8 w-full justify-center bg-background"
        >
          <RiCompass3Line data-icon="inline-start" />
          Join or Search Rooms
        </Button>
      </div>

      {/* Joined Rooms List */}
      <div className="flex items-center justify-between px-4 pt-3 pb-1.5">
        <span className="font-mono text-[10px] font-medium text-muted-foreground">
          Your Rooms ({rooms.length})
        </span>
      </div>

      <ScrollArea className="flex-1 px-2 pb-2">
        {rooms.length === 0 ? (
          <div className="mx-2 mt-2 border border-dashed border-border bg-background/70 p-4 text-center">
            <p className="font-sans text-xs text-muted-foreground">
              No rooms yet. Create one or join with a 6-digit code.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-1">
            {rooms.map((room) => {
              const selected = room.id === activeRoomId
              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => {
                    setActiveRoomId(room.id)
                    setMobileNavOpen(false)
                  }}
                  className={cn(
                    "group flex w-full flex-col gap-1.5 border px-3 py-2.5 text-left transition-colors",
                    selected
                      ? "border-foreground/20 bg-background text-foreground shadow-[inset_3px_0_0_0_var(--primary)]"
                      : "border-transparent bg-transparent text-foreground/80 hover:border-border hover:bg-background/60"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-heading text-xs font-bold">
                      {room.name}
                    </span>
                    <VisibilityBadge visibility={room.visibility} compact />
                  </div>
                  <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-muted-foreground">
                    <span className="truncate font-sans">
                      {room.lastMessageText || `Code #${room.code}`}
                    </span>
                    <span className="shrink-0 tabular-nums">#{room.code}</span>
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </ScrollArea>

      {/* 50MB/week Upload Quota Progress Bar (Bright Lime Accent) */}
      <div className="shrink-0 border-t border-border bg-mist-surface px-4 py-3">
        <div className="mb-1.5 flex items-center justify-between text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
            <RiUploadCloud2Line className="size-3.5 text-muted-foreground" />
            Weekly Uploads
          </span>
          <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
            {formatBytes(quota.usedBytes)} / 50 MB
          </span>
        </div>
        <Progress
          value={quota.percentUsed}
          className="w-full"
          aria-label="Weekly file upload usage"
        />
      </div>

      <Separator />

      {/* User Account Footer */}
      <div className="flex shrink-0 items-center justify-between gap-2 bg-mist-surface p-3">
        <button
          type="button"
          onClick={() => setAccountOpen(true)}
          className="flex min-w-0 flex-1 items-center gap-2.5 p-1 text-left transition-colors hover:bg-accent/60"
        >
          <Avatar className="size-8 border border-border">
            <AvatarFallback className="bg-background font-mono text-xs font-semibold text-foreground">
              {getInitials(user.displayName)}
            </AvatarFallback>
          </Avatar>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-xs font-semibold text-foreground">
              {user.displayName}
            </span>
            <span className="truncate font-mono text-[10px] text-muted-foreground">
              @{user.username}
              {!user.hasRealEmail && " · No email"}
            </span>
          </div>
        </button>

        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setAccountOpen(true)}
                aria-label="Account settings"
              />
            }
          >
            <RiSettings3Line />
          </TooltipTrigger>
          <TooltipContent>Account &amp; Storage</TooltipContent>
        </Tooltip>
      </div>
    </div>
  )

  return (
    <div className="flex h-svh w-full overflow-hidden bg-background">
      {/* Desktop 40% Mist Sidebar */}
      <aside className="hidden w-72 shrink-0 border-r border-border lg:block xl:w-80">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent side="left" className="w-76 p-0">
          <SheetHeader className="sr-only">
            <SheetTitle>Scope Navigation</SheetTitle>
          </SheetHeader>
          {sidebarContent}
        </SheetContent>
      </Sheet>

      {/* Main Chat Area (50% Pure White / Ultra-Light Mist Canvas) */}
      <main className="flex min-w-0 flex-1 flex-col bg-chat-canvas">
        {activeRoom ? (
          <>
            {/* Top Mist Header */}
            <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-mist-surface px-4">
              <div className="flex min-w-0 items-center gap-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="lg:hidden"
                  onClick={() => setMobileNavOpen(true)}
                  aria-label="Open rooms sidebar"
                >
                  <RiMenuLine />
                </Button>

                <div className="flex min-w-0 flex-col">
                  <div className="flex items-center gap-2">
                    <h1 className="truncate font-heading text-sm font-bold text-foreground sm:text-base">
                      {activeRoom.name}
                    </h1>
                    <VisibilityBadge visibility={activeRoom.visibility} />
                  </div>
                  <div className="hidden items-center gap-3 font-mono text-[10px] text-muted-foreground sm:flex">
                    <span className="inline-flex items-center gap-1">
                      <RiGroupLine className="size-3" />
                      {activeRoom.memberIds.length}{" "}
                      {activeRoom.memberIds.length === 1 ? "member" : "members"}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <RiTimeLine className="size-3" />
                      7-day auto-expiry
                    </span>
                    {isHost && <span>Host: You</span>}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {isHost &&
                  (activeRoom.visibility === "partial" ||
                    joinRequests.length > 0) && (
                    <HostRequestsPopover
                      roomId={activeRoom.id}
                      requests={joinRequests}
                    />
                  )}

                {/* Bright Lime 6-Digit Room Code Highlight */}
                <RoomCodeBadge code={activeRoom.code} />

                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Room options"
                      />
                    }
                  >
                    <RiMore2Fill />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52">
                    {isHost && (
                      <>
                        <DropdownMenuGroup>
                          <DropdownMenuLabel>
                            Room Visibility (Host)
                          </DropdownMenuLabel>
                          <DropdownMenuItem
                            onClick={() => handleVisibilityChange("public")}
                          >
                            Public (open search)
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => handleVisibilityChange("partial")}
                          >
                            Partially Public (approval)
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => handleVisibilityChange("private")}
                          >
                            Private (code only)
                          </DropdownMenuItem>
                        </DropdownMenuGroup>
                        <DropdownMenuSeparator />
                      </>
                    )}
                    <DropdownMenuGroup>
                      <DropdownMenuItem
                        variant="destructive"
                        onClick={handleLeaveRoom}
                      >
                        <RiLogoutBoxLine />
                        Leave Room
                      </DropdownMenuItem>
                    </DropdownMenuGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </header>

            {/* Pure White / Ultra-Light Mist Message Feed */}
            <ScrollArea className="flex-1 bg-background">
              <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 px-4 py-6 sm:px-6">
                {/* Room Retention Banner */}
                <div className="mb-2 flex items-center justify-between gap-2 border border-border bg-mist-surface/60 px-3 py-2 font-mono text-[11px] text-muted-foreground">
                  <span>
                    Messages in{" "}
                    <strong className="text-foreground">
                      {activeRoom.name}
                    </strong>{" "}
                    are kept for 7 days, then removed automatically.
                  </span>
                  <span className="hidden shrink-0 sm:inline">
                    Code #{activeRoom.code}
                  </span>
                </div>

                {messages.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-2 py-20 text-center">
                    <h2 className="font-heading text-lg font-bold text-foreground">
                      Start the conversation
                    </h2>
                    <p className="max-w-sm font-sans text-xs leading-relaxed text-muted-foreground">
                      Share code{" "}
                      <span className="bg-primary px-1.5 py-0.5 font-mono font-semibold text-primary-foreground">
                        {activeRoom.code}
                      </span>{" "}
                      so others can join. Messages older than 7 days clear
                      automatically.
                    </p>
                  </div>
                ) : (
                  <AnimatePresence initial={false}>
                    {messages
                      .filter((msg) => msg.expiresAt > Date.now())
                      .map((msg) => {
                        const isMine = msg.senderId === user.uid
                        const isImage =
                          msg.attachment?.contentType.startsWith("image/")

                        return (
                          <motion.div
                            key={msg.id}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                            transition={{
                              duration: 0.16,
                              ease: [0.22, 1, 0.36, 1],
                            }}
                            className={cn(
                              "flex flex-col gap-1",
                              isMine ? "items-end" : "items-start"
                            )}
                          >
                            <div
                              className={cn(
                                "flex items-center gap-2 px-0.5 font-mono text-[10px] text-muted-foreground",
                                isMine && "flex-row-reverse"
                              )}
                            >
                              <span className="font-medium text-foreground/80">
                                {isMine ? "You" : msg.senderName}
                              </span>
                              <span>{formatMessageTime(msg.createdAt)}</span>
                              <Tooltip>
                                <TooltipTrigger
                                  render={
                                    <span className="cursor-default opacity-70" />
                                  }
                                >
                                  · {formatTimeRemaining(msg.expiresAt)}
                                </TooltipTrigger>
                                <TooltipContent>
                                  Expires on{" "}
                                  {new Date(msg.expiresAt).toLocaleDateString()}
                                </TooltipContent>
                              </Tooltip>
                            </div>

                            {/* Incoming = Soft Cool Mist (#F1F5F9); Outgoing = Crisp Dark Slate */}
                            <div
                              className={cn(
                                "max-w-[85%] border px-3.5 py-2.5 sm:max-w-[72%]",
                                isMine
                                  ? "border-slate-900 bg-slate-900 text-slate-50 dark:border-slate-700 dark:bg-slate-800"
                                  : "border-border bg-mist-surface text-foreground"
                              )}
                            >
                              {msg.text && (
                                <p className="font-sans text-sm leading-relaxed break-words whitespace-pre-wrap">
                                  {msg.text}
                                </p>
                              )}

                              {msg.attachment && (
                                <div
                                  className={cn(
                                    "flex flex-col gap-2",
                                    msg.text && "mt-2.5"
                                  )}
                                >
                                  {isImage ? (
                                    <a
                                      href={msg.attachment.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="block overflow-hidden border border-border/60"
                                    >
                                      <img
                                        src={msg.attachment.url}
                                        alt={msg.attachment.name}
                                        className="max-h-64 w-auto object-contain"
                                      />
                                    </a>
                                  ) : null}

                                  <a
                                    href={msg.attachment.url}
                                    download={msg.attachment.name}
                                    target="_blank"
                                    rel="noreferrer"
                                    className={cn(
                                      "flex items-center justify-between gap-3 border px-2.5 py-2 font-mono text-[11px] transition-opacity hover:opacity-85",
                                      isMine
                                        ? "border-slate-700 bg-slate-800/80 text-slate-100"
                                        : "border-border bg-background text-foreground"
                                    )}
                                  >
                                    <span className="flex min-w-0 items-center gap-2">
                                      <RiFileTextLine className="size-4 shrink-0" />
                                      <span className="truncate">
                                        {msg.attachment.name}
                                      </span>
                                    </span>
                                    <span className="flex shrink-0 items-center gap-1.5 opacity-75">
                                      {formatBytes(msg.attachment.sizeBytes)}
                                      <RiDownloadLine className="size-3.5" />
                                    </span>
                                  </a>
                                </div>
                              )}
                            </div>
                          </motion.div>
                        )
                      })}
                  </AnimatePresence>
                )}
                <div ref={messagesEndRef} />
              </div>
            </ScrollArea>

            {/* Bottom Mist Input Bar */}
            <footer className="shrink-0 border-t border-border bg-mist-surface px-4 py-3">
              <div className="mx-auto flex w-full max-w-3xl flex-col gap-2">
                {composerError && (
                  <Alert variant="destructive" className="py-2">
                    <AlertDescription>{composerError}</AlertDescription>
                  </Alert>
                )}

                {pendingFile && (
                  <div className="flex items-center justify-between gap-2 border border-border bg-background px-3 py-2 text-xs">
                    <div className="flex min-w-0 items-center gap-2">
                      <RiFileTextLine className="size-4 shrink-0 text-muted-foreground" />
                      <span className="truncate font-medium text-foreground">
                        {pendingFile.name}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                        {formatBytes(pendingFile.size)}
                      </span>
                    </div>
                    <Button
                      type="button"
                      size="icon-xs"
                      variant="ghost"
                      onClick={() => setPendingFile(null)}
                      aria-label="Remove attachment"
                    >
                      <RiCloseLine />
                    </Button>
                  </div>
                )}

                {uploadProgress !== null && (
                  <div className="flex items-center gap-2">
                    <Progress value={uploadProgress} className="flex-1" />
                    <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                      {uploadProgress}%
                    </span>
                  </div>
                )}

                <form
                  onSubmit={handleSend}
                  className="flex items-end gap-2"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    onChange={handleFilePick}
                    className="hidden"
                  />

                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-lg"
                          className="shrink-0 bg-background"
                          disabled={sending || quota.remainingBytes <= 0}
                          onClick={() => fileInputRef.current?.click()}
                          aria-label="Attach file"
                        />
                      }
                    >
                      <RiAttachment2 />
                    </TooltipTrigger>
                    <TooltipContent>
                      Attach file ({formatBytes(quota.remainingBytes)} left this
                      week)
                    </TooltipContent>
                  </Tooltip>

                  <Textarea
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={`Message ${activeRoom.name}...`}
                    rows={1}
                    className="min-h-9 max-h-36 flex-1 resize-none bg-background font-sans text-sm"
                  />

                  {/* Bright Lime Primary Send Button with Dark Slate Text */}
                  <Button
                    type="submit"
                    size="lg"
                    disabled={sending || (!draft.trim() && !pendingFile)}
                    className="shrink-0 px-4 font-semibold"
                  >
                    <RiSendPlane2Fill data-icon="inline-start" />
                    {sending ? "Sending" : "Send"}
                  </Button>
                </form>
              </div>
            </footer>
          </>
        ) : (
          /* Empty State when user has no active room selected */
          <div className="flex flex-1 flex-col">
            <header className="flex h-14 items-center border-b border-border bg-mist-surface px-4 lg:hidden">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open rooms sidebar"
              >
                <RiMenuLine />
              </Button>
              <span className="ml-2 font-heading text-base font-bold text-foreground">
                Scope
              </span>
            </header>

            <div className="flex flex-1 flex-col items-center justify-center gap-5 bg-background p-8 text-center">
              <div className="flex max-w-md flex-col items-center gap-2">
                <h2 className="font-heading text-2xl font-bold text-foreground">
                  Open a room or enter a 6-digit code
                </h2>
                <p className="font-sans text-sm leading-relaxed text-muted-foreground">
                  Create a new Public, Partially Public, or Private room, or
                  search active rooms to jump into a conversation.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <Button
                  type="button"
                  size="lg"
                  onClick={() => setCreateOpen(true)}
                  className="font-semibold"
                >
                  <RiAddLine data-icon="inline-start" />
                  Create Room
                </Button>
                <Button
                  type="button"
                  size="lg"
                  variant="outline"
                  onClick={() => setJoinOpen(true)}
                >
                  <RiCompass3Line data-icon="inline-start" />
                  Join or Search Rooms
                </Button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Dialogs */}
      <CreateRoomDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        user={user}
        onCreated={(room) => setActiveRoomId(room.id)}
      />

      <JoinRoomDialog
        open={joinOpen}
        onOpenChange={setJoinOpen}
        user={user}
        joinedRoomIds={joinedRoomIds}
        onJoined={(room) => setActiveRoomId(room.id)}
      />

      <AccountSettingsDialog
        open={accountOpen}
        onOpenChange={setAccountOpen}
        user={user}
        quota={quota}
        onUserUpdated={onUserUpdated}
      />
    </div>
  )
}
