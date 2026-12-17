import type { User } from "@/types"
import { ApiError, http } from "@/lib/http"

export type SessionUser = Pick<User, "id" | "name" | "email" | "role">

export async function login(email: string, password: string): Promise<SessionUser> {
  const { user } = await http<{ user: SessionUser }>("/auth/login", {
    method: "POST",
    body: { email: email.trim().toLowerCase(), password },
  })
  return user
}

export async function logout(): Promise<void> {
  await http("/auth/logout", { method: "POST" })
}

// Returns the signed-in user, or null when nobody is signed in
export async function getSession(): Promise<SessionUser | null> {
  try {
    const { user } = await http<{ user: SessionUser }>("/auth/me")
    return user
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null
    throw error
  }
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  await http("/auth/change-password", {
    method: "POST",
    body: { currentPassword, newPassword },
  })
}