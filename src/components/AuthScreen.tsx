import { useState, type FormEvent } from "react"
import { motion } from "motion/react"
import {
  RiArrowLeftLine,
  RiGoogleFill,
  RiInformationLine,
  RiLockPasswordLine,
  RiMailSendLine,
  RiShieldCheckLine,
  RiTimeLine,
  RiUploadCloud2Line,
} from "@remixicon/react"

import BlurText from "@/components/BlurText"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { scopeService } from "@/lib/scopeService"

export function AuthScreen() {
  const [mode, setMode] = useState<"signin" | "signup" | "reset">("signin")

  // Sign-in state
  const [loginIdentifier, setLoginIdentifier] = useState("")
  const [loginPassword, setLoginPassword] = useState("")

  // Sign-up state
  const [signupUsername, setSignupUsername] = useState("")
  const [signupDisplayName, setSignupDisplayName] = useState("")
  const [signupPassword, setSignupPassword] = useState("")
  const [signupEmail, setSignupEmail] = useState("")

  // Reset password state
  const [resetIdentifier, setResetIdentifier] = useState("")
  const [resetSuccess, setResetSuccess] = useState<string | null>(null)

  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const handleGoogle = async () => {
    setError(null)
    setBusy(true)
    try {
      await scopeService.signInWithGoogle()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google sign-in failed.")
    } finally {
      setBusy(false)
    }
  }

  const handleSignIn = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await scopeService.signInWithCredentials({
        identifier: loginIdentifier,
        password: loginPassword,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in.")
    } finally {
      setBusy(false)
    }
  }

  const handleSignUp = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await scopeService.signUpWithUsername({
        username: signupUsername,
        displayName: signupDisplayName,
        password: signupPassword,
        email: signupEmail,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create account.")
    } finally {
      setBusy(false)
    }
  }

  const handleReset = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setResetSuccess(null)
    setBusy(true)
    try {
      const { sentTo } = await scopeService.sendPasswordReset(resetIdentifier)
      setResetSuccess(
        scopeService.mode === "firebase"
          ? `Password reset link sent to ${sentTo}. Check your inbox.`
          : `Preview mode: password reset email simulated for ${sentTo}.`
      )
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not send reset email."
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-svh grid-cols-1 bg-background lg:grid-cols-12">
      {/* Left 40% Mist Editorial Column */}
      <aside className="flex flex-col justify-between border-b border-border bg-mist-surface p-8 lg:col-span-5 lg:border-r lg:border-b-0 lg:p-12">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex size-7 items-center justify-center bg-primary font-heading text-sm font-bold text-primary-foreground">
              S
            </span>
            <span className="font-heading text-lg font-bold tracking-tight text-foreground">
              Scope
            </span>
          </div>
          {scopeService.mode === "local" && (
            <span className="border border-border bg-background px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
              Local Preview
            </span>
          )}
        </div>

        <div className="my-12 flex max-w-md flex-col gap-6">
          <BlurText
            text="Focused chat rooms that clear themselves every week."
            delay={45}
            stepDuration={0.32}
            animateBy="words"
            direction="bottom"
            trigger="load"
            className="font-heading text-3xl leading-snug font-bold tracking-tight text-foreground sm:text-4xl"
          />
          <p className="font-sans text-sm leading-relaxed text-muted-foreground">
            Open a room with a unique 6-digit code. Keep it Public, require host
            approval as Partially Public, or stay Private by code only.
          </p>

          <div className="mt-2 grid grid-cols-1 gap-3 border-t border-border pt-6">
            <div className="flex items-start gap-3">
              <RiTimeLine className="mt-0.5 size-4 shrink-0 text-foreground" />
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-semibold text-foreground">
                  7-day rolling retention
                </span>
                <span className="font-sans text-xs text-muted-foreground">
                  Messages older than one week expire automatically and are
                  filtered out immediately.
                </span>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <RiShieldCheckLine className="mt-0.5 size-4 shrink-0 text-foreground" />
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-semibold text-foreground">
                  Three visibility tiers
                </span>
                <span className="font-sans text-xs text-muted-foreground">
                  Public discovery, Partially Public with host permission, or
                  Private 6-digit code access.
                </span>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <RiUploadCloud2Line className="mt-0.5 size-4 shrink-0 text-foreground" />
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-semibold text-foreground">
                  50 MB weekly file allowance
                </span>
                <span className="font-sans text-xs text-muted-foreground">
                  Share images and files cleanly with a live rolling weekly
                  upload meter.
                </span>
              </div>
            </div>
          </div>
        </div>

        <p className="font-mono text-[11px] text-muted-foreground">
          {scopeService.mode === "firebase"
            ? "Connected to Firebase Auth, Firestore & Storage"
            : "Running in Local Preview — add Firebase keys in .env for cloud sync"}
        </p>
      </aside>

      {/* Right Pure White Auth Panel */}
      <main className="flex items-center justify-center bg-background p-6 sm:p-12 lg:col-span-7">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="flex w-full max-w-md flex-col gap-6"
        >
          {mode === "reset" ? (
            <div className="flex flex-col gap-5">
              <button
                type="button"
                onClick={() => {
                  setMode("signin")
                  setError(null)
                  setResetSuccess(null)
                }}
                className="inline-flex w-fit items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                <RiArrowLeftLine className="size-3.5" />
                Back to sign in
              </button>

              <div className="flex flex-col gap-1.5">
                <h1 className="font-heading text-2xl font-bold text-foreground">
                  Reset your password
                </h1>
                <p className="font-sans text-xs leading-relaxed text-muted-foreground">
                  Enter your email address or username. We&apos;ll send a
                  Firebase password reset link to your linked email.
                </p>
              </div>

              {error && (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              {resetSuccess && (
                <Alert>
                  <RiMailSendLine className="size-4" />
                  <AlertDescription>{resetSuccess}</AlertDescription>
                </Alert>
              )}

              <form onSubmit={handleReset} className="flex flex-col gap-4">
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="reset-id">
                      Email or Username
                    </FieldLabel>
                    <Input
                      id="reset-id"
                      value={resetIdentifier}
                      onChange={(e) => setResetIdentifier(e.target.value)}
                      placeholder="you@example.com or username"
                      required
                    />
                  </Field>
                </FieldGroup>

                <Button
                  type="submit"
                  disabled={busy}
                  className="h-9 w-full font-semibold"
                >
                  <RiLockPasswordLine data-icon="inline-start" />
                  {busy ? "Sending..." : "Send reset link"}
                </Button>
              </form>
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-1.5">
                <h1 className="font-heading text-2xl font-bold text-foreground">
                  {mode === "signin"
                    ? "Sign in to Scope"
                    : "Create your Scope account"}
                </h1>
                <p className="font-sans text-xs leading-relaxed text-muted-foreground">
                  Continue with Google OAuth 2.0 or use a username and password.
                </p>
              </div>

              <Button
                type="button"
                variant="outline"
                onClick={handleGoogle}
                disabled={busy}
                className="h-9 w-full border-border bg-mist-surface text-foreground hover:bg-accent"
              >
                <RiGoogleFill data-icon="inline-start" />
                Continue with Google
              </Button>

              <div className="flex items-center gap-3">
                <Separator className="flex-1" />
                <span className="font-mono text-[11px] text-muted-foreground">
                  or with username
                </span>
                <Separator className="flex-1" />
              </div>

              {error && (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              <Tabs
                value={mode}
                onValueChange={(val) => {
                  setMode(val as "signin" | "signup")
                  setError(null)
                }}
              >
                <TabsList className="w-full">
                  <TabsTrigger value="signin">Sign In</TabsTrigger>
                  <TabsTrigger value="signup">Create Account</TabsTrigger>
                </TabsList>

                <TabsContent value="signin" className="mt-4">
                  <form onSubmit={handleSignIn} className="flex flex-col gap-4">
                    <FieldGroup>
                      <Field>
                        <FieldLabel htmlFor="signin-id">
                          Username or Email
                        </FieldLabel>
                        <Input
                          id="signin-id"
                          autoComplete="username"
                          value={loginIdentifier}
                          onChange={(e) => setLoginIdentifier(e.target.value)}
                          placeholder="maya.chen"
                          required
                        />
                      </Field>
                      <Field>
                        <div className="flex items-center justify-between">
                          <FieldLabel htmlFor="signin-pw">Password</FieldLabel>
                          <button
                            type="button"
                            onClick={() => {
                              setMode("reset")
                              setError(null)
                            }}
                            className="text-[11px] text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                          >
                            Reset password
                          </button>
                        </div>
                        <Input
                          id="signin-pw"
                          type="password"
                          autoComplete="current-password"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="••••••••"
                          required
                        />
                      </Field>
                    </FieldGroup>

                    <Button
                      type="submit"
                      disabled={busy}
                      className="h-9 w-full font-semibold"
                    >
                      {busy ? "Signing in..." : "Sign in"}
                    </Button>
                  </form>
                </TabsContent>

                <TabsContent value="signup" className="mt-4">
                  <form onSubmit={handleSignUp} className="flex flex-col gap-4">
                    <FieldGroup>
                      <Field>
                        <FieldLabel htmlFor="signup-username">
                          Username
                        </FieldLabel>
                        <Input
                          id="signup-username"
                          autoComplete="username"
                          value={signupUsername}
                          onChange={(e) => setSignupUsername(e.target.value)}
                          placeholder="alex.rivera"
                          required
                        />
                        <FieldDescription>
                          3–24 characters: letters, numbers, dots, underscores,
                          or hyphens.
                        </FieldDescription>
                      </Field>

                      <Field>
                        <FieldLabel htmlFor="signup-name">
                          Display Name (optional)
                        </FieldLabel>
                        <Input
                          id="signup-name"
                          value={signupDisplayName}
                          onChange={(e) => setSignupDisplayName(e.target.value)}
                          placeholder="Alex Rivera"
                        />
                      </Field>

                      <Field>
                        <FieldLabel htmlFor="signup-password">
                          Password
                        </FieldLabel>
                        <Input
                          id="signup-password"
                          type="password"
                          autoComplete="new-password"
                          value={signupPassword}
                          onChange={(e) => setSignupPassword(e.target.value)}
                          placeholder="At least 6 characters"
                          minLength={6}
                          required
                        />
                      </Field>

                      <Field>
                        <FieldLabel htmlFor="signup-email">
                          Email (optional — can add later)
                        </FieldLabel>
                        <Input
                          id="signup-email"
                          type="email"
                          autoComplete="email"
                          value={signupEmail}
                          onChange={(e) => setSignupEmail(e.target.value)}
                          placeholder="you@example.com"
                        />
                        <FieldDescription>
                          Add now or anytime later in Account Settings to enable
                          password resets.
                        </FieldDescription>
                      </Field>
                    </FieldGroup>

                    <Button
                      type="submit"
                      disabled={busy}
                      className="h-9 w-full font-semibold"
                    >
                      {busy ? "Creating account..." : "Create account"}
                    </Button>
                  </form>
                </TabsContent>
              </Tabs>

              {scopeService.mode === "local" && (
                <div className="flex items-start gap-2 border border-border bg-mist-surface p-3 text-[11px] text-muted-foreground">
                  <RiInformationLine className="mt-0.5 size-3.5 shrink-0 text-foreground" />
                  <span className="font-sans">
                    Preview mode is active. Click{" "}
                    <strong className="text-foreground">
                      Continue with Google
                    </strong>{" "}
                    or create a username to explore Scope right away.
                  </span>
                </div>
              )}
            </>
          )}
        </motion.div>
      </main>
    </div>
  )
}
