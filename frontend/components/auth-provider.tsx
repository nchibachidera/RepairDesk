"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import * as authApi from "@/lib/auth-api"
import type { SessionUser } from "@/lib/auth-api"

// The demo version saved the user in the browser. We delete that leftover once.
const OLD_STORAGE_KEY = "repairdesk.user"

type AuthContextValue = {
  user: SessionUser | null
  ready: boolean
  signIn: (email: string, password: string) => Promise<SessionUser>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null)
  const [ready, setReady] = useState(false)

  // On every page load, ask the server who is signed in (the httpOnly cookie answers)
  useEffect(() => {
    window.localStorage.removeItem(OLD_STORAGE_KEY)
    let cancelled = false
    authApi
      .getSession()
      .then(sessionUser => {
        if (!cancelled) setUser(sessionUser)
      })
      .catch(() => {
        if (!cancelled) setUser(null)
      })
      .finally(() => {
        if (!cancelled) setReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Any request that comes back 401 means the session ended: show the login page
  useEffect(() => {
    const onUnauthorized = () => setUser(null)
    window.addEventListener("repairdesk:unauthorized", onUnauthorized)
    return () => window.removeEventListener("repairdesk:unauthorized", onUnauthorized)
  }, [])

  const signIn = useCallback(async (email: string, password: string) => {
    const signedInUser = await authApi.login(email, password)
    setUser(signedInUser)
    return signedInUser
  }, [])

  const signOut = useCallback(async () => {
    try {
      await authApi.logout()
    } finally {
      setUser(null)
    }
  }, [])

  const value = useMemo(() => ({ user, ready, signIn, signOut }), [user, ready, signIn, signOut])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error("useAuth must be used inside AuthProvider")
  return context
}
