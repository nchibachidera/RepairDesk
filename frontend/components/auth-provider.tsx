"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import type { User } from "@/types"
import * as api from "@/lib/api"

const STORAGE_KEY = "repairdesk.user"

type AuthContextValue = {
  user: User | null
  ready: boolean
  signIn: (email: string, password: string) => Promise<User>
  signOut: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY)
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<User>
        if (typeof parsed.id === "string" && typeof parsed.email === "string") {
          void api.getUsers().then(users => {
            const restored = users.find(candidate => candidate.id === parsed.id && candidate.email === parsed.email) ?? null
            setUser(restored)
            api.setCurrentUser(restored)
            if (!restored) window.localStorage.removeItem(STORAGE_KEY)
          }).finally(() => setReady(true))
          return
        }
        window.localStorage.removeItem(STORAGE_KEY)
      }
    } catch {
      window.localStorage.removeItem(STORAGE_KEY)
    }
    setReady(true)
  }, [])

  const signIn = useCallback(async (email: string, password: string) => {
    const signedInUser = await api.login(email, password)
    setUser(signedInUser)
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(signedInUser))
    return signedInUser
  }, [])

  const signOut = useCallback(() => {
    window.localStorage.removeItem(STORAGE_KEY)
    api.setCurrentUser(null)
    setUser(null)
  }, [])

  const value = useMemo(() => ({ user, ready, signIn, signOut }), [user, ready, signIn, signOut])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error("useAuth must be used inside AuthProvider")
  return context
}
