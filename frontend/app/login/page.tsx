"use client"

import { useEffect, useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { ArrowRight, ShieldCheck, Wrench } from "lucide-react"
import { FormField } from "@/components/repairdesk-ui"
import { useAuth } from "@/components/auth-provider"

export default function LoginPage() {
  const router = useRouter()
  const { user, ready, signIn } = useAuth()
  const [error, setError] = useState("")
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (ready && user) router.replace("/")
  }, [ready, router, user])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError("")
    setSubmitting(true)
    const form = new FormData(event.currentTarget)
    try {
      await signIn(String(form.get("email")), String(form.get("password")))
      router.replace("/")
    } catch {
      setError("The email or password is incorrect. Please try again.")
    } finally {
      setSubmitting(false)
    }
  }

  return <main className="login-screen">
    <div className="login-brand"><div className="brand-mark"><Wrench aria-hidden="true"/></div><span>Repair<span>Desk</span></span></div>
    <section className="login-card" aria-labelledby="login-title">
      <span className="eyebrow">REPAIRDESK WORKSPACE</span>
      <h1 id="login-title">Sign in to your account</h1>
      <p className="muted">Manage repairs, customers, inventory, and sales.</p>
      <form onSubmit={handleSubmit}>
        <FormField label="Email address"><input className="input" type="email" name="email" autoComplete="username" required/></FormField>
        <FormField label="Password"><input className="input" type="password" name="password" autoComplete="current-password" minLength={8} required/></FormField>
        <label className="checkbox-row"><input type="checkbox" name="remember" defaultChecked/> Remember me</label>
        {error && <p className="login-error" role="alert">{error}</p>}
        <button className="btn btn-primary full" type="submit" disabled={submitting}>{submitting ? "Signing in…" : "Sign in"}<ArrowRight size={16}/></button>
      </form>
      <div className="login-hint"><ShieldCheck size={15}/><span>Demo accounts: owner@repairdesk.com or staff@repairdesk.com · password123</span></div>
    </section>
    <p className="login-footer">© 2026 RepairDesk · Shop management</p>
  </main>
}
