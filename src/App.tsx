import { useEffect, useState } from "react"

import { AuthScreen } from "@/components/AuthScreen"
import { ChatWorkspace } from "@/components/ChatWorkspace"
import { scopeService } from "@/lib/scopeService"
import type { UserProfile } from "@/types/scope"

export function App() {
  const [user, setUser] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const unsub = scopeService.subscribeAuth((profile) => {
      setUser(profile)
      setLoading(false)
    })
    return unsub
  }, [])

  if (loading) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-background">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex size-6 items-center justify-center bg-primary font-heading text-xs font-bold text-primary-foreground">
            S
          </span>
          <span className="font-mono text-xs text-muted-foreground">
            Loading Scope...
          </span>
        </div>
      </div>
    )
  }

  if (!user) {
    return <AuthScreen />
  }

  return <ChatWorkspace user={user} onUserUpdated={setUser} />
}

export default App
