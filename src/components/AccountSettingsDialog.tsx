import { useState, type FormEvent } from "react"
import {
  RiCheckLine,
  RiLockPasswordLine,
  RiLogoutBoxRLine,
  RiMailAddLine,
  RiShieldUserLine,
} from "@remixicon/react"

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
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import { formatBytes, formatTimeRemaining } from "@/lib/format"
import { scopeService } from "@/lib/scopeService"
import type { UserProfile, WeeklyQuota } from "@/types/scope"

interface AccountSettingsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  user: UserProfile
  quota: WeeklyQuota
  onUserUpdated: (user: UserProfile) => void
}

export function AccountSettingsDialog({
  open,
  onOpenChange,
  user,
  quota,
  onUserUpdated,
}: AccountSettingsDialogProps) {
  const [newEmail, setNewEmail] = useState(user.email || "")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const handleSaveEmail = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setMessage(null)
    setBusy(true)
    try {
      const updated = await scopeService.addEmailToAccount(newEmail)
      onUserUpdated(updated)
      setMessage(
        scopeService.mode === "firebase"
          ? `Verification sent to ${newEmail.trim()}. Your email has been linked.`
          : `Email ${newEmail.trim()} linked to your account.`
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update email.")
    } finally {
      setBusy(false)
    }
  }

  const handleSendPasswordReset = async () => {
    setError(null)
    setMessage(null)
    setBusy(true)
    try {
      const { sentTo } = await scopeService.sendPasswordReset(
        user.email || user.username
      )
      setMessage(
        scopeService.mode === "firebase"
          ? `Password reset email sent to ${sentTo}.`
          : `Preview mode: password reset simulated for ${sentTo}.`
      )
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not send password reset."
      )
    } finally {
      setBusy(false)
    }
  }

  const handleSignOut = async () => {
    await scopeService.signOut()
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-heading text-base font-bold">
            Account &amp; Storage
          </DialogTitle>
          <DialogDescription className="font-sans">
            Manage your linked email, password reset, and rolling 7-day file
            upload allowance.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {message && (
          <Alert>
            <RiCheckLine className="size-4" />
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        )}

        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between border border-border bg-mist-surface p-3">
            <div className="flex flex-col gap-0.5">
              <span className="font-heading text-sm font-bold text-foreground">
                {user.displayName}
              </span>
              <span className="font-mono text-[11px] text-muted-foreground">
                @{user.username}
              </span>
            </div>
            <span className="inline-flex items-center gap-1 border border-border bg-background px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
              <RiShieldUserLine className="size-3" />
              {user.provider === "google" ? "Google OAuth" : "Username"}
            </span>
          </div>

          {user.provider === "password" && (
            <form onSubmit={handleSaveEmail} className="flex flex-col gap-3">
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="account-email">
                    {user.hasRealEmail
                      ? "Linked Email Address"
                      : "Add Email Address"}
                  </FieldLabel>
                  <div className="flex gap-2">
                    <Input
                      id="account-email"
                      type="email"
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder="you@example.com"
                      required
                    />
                    <Button
                      type="submit"
                      variant="outline"
                      disabled={busy}
                      className="shrink-0"
                    >
                      <RiMailAddLine data-icon="inline-start" />
                      {user.hasRealEmail ? "Update" : "Add Email"}
                    </Button>
                  </div>
                  <FieldDescription>
                    {user.hasRealEmail
                      ? "Used for Firebase password reset emails."
                      : "You signed up with a username only. Add an email anytime to enable password resets."}
                  </FieldDescription>
                </Field>
              </FieldGroup>
            </form>
          )}

          {user.provider === "password" && (
            <div className="flex items-center justify-between border border-border p-3">
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-medium text-foreground">
                  Password Reset
                </span>
                <span className="font-sans text-[11px] text-muted-foreground">
                  Send a Firebase reset link to your linked email.
                </span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={handleSendPasswordReset}
              >
                <RiLockPasswordLine data-icon="inline-start" />
                Reset
              </Button>
            </div>
          )}

          <Separator />

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-foreground">
                Weekly File Uploads
              </span>
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {formatBytes(quota.usedBytes)} / 50 MB
              </span>
            </div>
            <Progress value={quota.percentUsed} className="w-full" />
            {quota.activeUploads.length > 0 ? (
              <div className="mt-1 flex max-h-28 flex-col gap-1 overflow-y-auto border border-border bg-mist-surface/50 p-2">
                {quota.activeUploads.map((up) => (
                  <div
                    key={up.id}
                    className="flex items-center justify-between gap-2 font-mono text-[10px] text-muted-foreground"
                  >
                    <span className="truncate text-foreground">
                      {up.fileName}
                    </span>
                    <span className="shrink-0">
                      {formatBytes(up.sizeBytes)} ·{" "}
                      {formatTimeRemaining(up.expiresAt)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="font-sans text-[11px] text-muted-foreground">
                No files uploaded in the last 7 days.
              </p>
            )}
          </div>
        </div>

        <DialogFooter className="mt-2">
          <Button
            type="button"
            variant="destructive"
            onClick={handleSignOut}
            className="w-full sm:w-auto"
          >
            <RiLogoutBoxRLine data-icon="inline-start" />
            Sign Out
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
