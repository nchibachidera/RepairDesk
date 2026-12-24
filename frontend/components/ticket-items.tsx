"use client"

import { useEffect, useState } from "react"
import { CreditCard, Package } from "lucide-react"
import * as api from "@/lib/api"
import type { PartLine, PaymentLine } from "@/lib/api"
import { EmptyState } from "@/components/repairdesk-ui"

const money = (n: number) => `₦${n.toLocaleString("en-NG")}`
const when = (d: string) =>
  new Date(d).toLocaleString("en-NG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })

export function TicketParts({ ticketId }: { ticketId: string }) {
  const [parts, setParts] = useState<PartLine[] | null>(null)
  const [error, setError] = useState("")

  useEffect(() => {
    let cancelled = false
    api
      .getTicketParts(ticketId)
      .then(result => {
        if (!cancelled) setParts(result)
      })
      .catch(e => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not load the parts.")
      })
    return () => {
      cancelled = true
    }
  }, [ticketId])

  if (error) return <p className="muted">{error}</p>
  if (!parts) return <p className="muted tiny">Loading parts…</p>
  if (!parts.length) {
    return <EmptyState title="No parts recorded" description="Parts used on this repair will appear here." />
  }

  const total = parts.reduce((sum, p) => sum + p.lineTotal, 0)
  return (
    <>
      <div className="low-stock-list">
        {parts.map(p => (
          <div className="stock-item" key={p.id}>
            <div className="stock-product">
              <span className="stock-icon">
                <Package size={17} />
              </span>
              <div>
                <strong>{p.productName}</strong>
                <small>{p.sku}</small>
              </div>
            </div>
            <div className="stock-qty">
              <strong>{p.quantity}</strong>
              <small>× {money(p.unitPrice)}</small>
            </div>
          </div>
        ))}
      </div>
      <div className="payment-summary">
        <span>
          Parts value <strong>{money(total)}</strong>
        </span>
      </div>
    </>
  )
}

export function TicketPayments({ ticketId }: { ticketId: string }) {
  const [payments, setPayments] = useState<PaymentLine[] | null>(null)
  const [error, setError] = useState("")

  useEffect(() => {
    let cancelled = false
    api
      .getTicketPayments(ticketId)
      .then(result => {
        if (!cancelled) setPayments(result)
      })
      .catch(e => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not load the payments.")
      })
    return () => {
      cancelled = true
    }
  }, [ticketId])

  if (error) return <p className="muted">{error}</p>
  if (!payments) return <p className="muted tiny">Loading payments…</p>
  if (!payments.length) return <p className="muted tiny">No payments recorded yet.</p>

  return (
    <div className="low-stock-list">
      {payments.map(p => (
        <div className="stock-item" key={p.id}>
          <div className="stock-product">
            <span className="stock-icon">
              <CreditCard size={17} />
            </span>
            <div>
              <strong>{money(p.amount)}</strong>
              <small>
                {p.method}
                {p.receivedBy ? ` · ${p.receivedBy}` : ""}
              </small>
            </div>
          </div>
          <div className="stock-qty">
            <small>{when(p.createdAt)}</small>
          </div>
        </div>
      ))}
    </div>
  )
}