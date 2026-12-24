"use client"

import { useCallback, useEffect, useState } from "react"
import { CreditCard, Package, Wrench } from "lucide-react"
import * as api from "@/lib/api"
import type { ReportData } from "@/lib/api"
import { EmptyState, PageHeader, Skeleton, StatCard } from "@/components/repairdesk-ui"

const money = (n: number) => `₦${n.toLocaleString("en-NG")}`
const iso = (d: Date) => d.toLocaleDateString("en-CA") // YYYY-MM-DD
const daysAgo = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return iso(d)
}
const pretty = (s: string) =>
  new Date(`${s}T00:00:00`).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })
const initials = (name: string) =>
  name
    .split(" ")
    .map(n => n[0])
    .join("")
    .slice(0, 2)
const METHOD_LABELS: Record<string, string> = { cash: "Cash", transfer: "Transfer", pos: "POS" }

// Text starting with = + - @ can run as a formula when a CSV is opened in Excel, so it gets a leading apostrophe
function csvCell(value: string | number) {
  let text = String(value)
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}

function exportCsv(data: ReportData) {
  const rows: (string | number)[][] = [
    ["RepairDesk report", `${data.range.from} to ${data.range.to}`],
    [],
    ["Summary"],
    ["Repair payments", data.summary.repairsIncome],
    ["Accessory sales", data.summary.salesIncome],
    ["Total income", data.summary.totalIncome],
    ["Payments recorded", data.summary.paymentsCount],
    ["Sales recorded", data.summary.salesCount],
    [],
    ["Income by payment method", "Total"],
    ...data.byMethod.map(m => [METHOD_LABELS[m.method] ?? m.method, m.total]),
    [],
    ["Top selling products", "Units sold", "Revenue"],
    ...data.topProducts.map(p => [p.name, p.unitsSold, p.revenue]),
    [],
    ["Repairs by technician", "Received", "Completed"],
    ...data.technicians.map(t => [t.technician, t.received, t.completed]),
  ]
  const csv = rows.map(row => row.map(csvCell).join(",")).join("\r\n")
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" })
  const link = document.createElement("a")
  link.href = URL.createObjectURL(blob)
  link.download = `repairdesk-report-${data.range.from}-to-${data.range.to}.csv`
  link.click()
  URL.revokeObjectURL(link.href)
}

export function ReportsView({ notify }: { notify: (message: string) => void }) {
  const [from, setFrom] = useState(daysAgo(29))
  const [to, setTo] = useState(iso(new Date()))
  const [data, setData] = useState<ReportData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  const load = useCallback(async (f: string, t: string) => {
    if (f > t) {
      setError("The start date must not be after the end date.")
      return
    }
    setLoading(true)
    setError("")
    try {
      setData(await api.getReports({ from: f, to: t }))
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the report.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load(daysAgo(29), iso(new Date()))
  }, [load])

  const preset = (days: number) => {
    const f = daysAgo(days - 1)
    const t = iso(new Date())
    setFrom(f)
    setTo(t)
    void load(f, t)
  }

  const top = data?.topProducts ?? []
  const methods = data?.byMethod ?? []
  const technicians = data?.technicians ?? []
  const methodMax = Math.max(...methods.map(m => m.total), 1)

  return (
    <>
      <PageHeader
        title="Reports"
        description="Understand what's bringing customers through your door. Voided sales are not counted."
        action={() => (data ? exportCsv(data) : notify("Load a report first"))}
        actionLabel="Export CSV"
      />

      <div className="report-controls">
        <button className="btn btn-outline" onClick={() => preset(7)}>Last 7 days</button>
        <button className="btn btn-outline" onClick={() => preset(30)}>Last 30 days</button>
        <button className="btn btn-outline" onClick={() => preset(90)}>Last 90 days</button>
        <input className="input" style={{ width: "auto" }} type="date" value={from} max={to} onChange={e => setFrom(e.target.value)} aria-label="From date" />
        <span className="muted tiny">to</span>
        <input className="input" style={{ width: "auto" }} type="date" value={to} min={from} onChange={e => setTo(e.target.value)} aria-label="To date" />
        <button className="btn btn-primary" onClick={() => void load(from, to)}>Apply</button>
      </div>

      {error && <p className="login-error" role="alert">{error}</p>}
      {loading && <Skeleton lines={6} />}

      {!loading && data && (
        <>
          <p className="muted tiny">
            {pretty(data.range.from)} — {pretty(data.range.to)}
          </p>
          <div className="stats-grid three-stats">
            <StatCard label="Total income" value={money(data.summary.totalIncome)} change="Repairs and sales" icon={<CreditCard size={18} />} tone="blue" />
            <StatCard label="Repair payments" value={money(data.summary.repairsIncome)} change={`${data.summary.paymentsCount} payments`} icon={<Wrench size={18} />} tone="violet" />
            <StatCard label="Accessory sales" value={money(data.summary.salesIncome)} change={`${data.summary.salesCount} receipts`} icon={<Package size={18} />} tone="green" />
          </div>

          <div className="dashboard-grid reports-grid">
            <section className="panel detail-card">
              <div className="panel-heading">
                <div>
                  <h2>Top selling products</h2>
                  <p>By units sold in this period</p>
                </div>
              </div>
              {top.length ? (
                top.map((p, i) => (
                  <div className="rank-row" key={p.productId}>
                    <span className="rank-number">{String(i + 1).padStart(2, "0")}</span>
                    <div className="cell-stack">
                      <strong>{p.name}</strong>
                      <small>{money(p.revenue)}</small>
                    </div>
                    <strong>{p.unitsSold} sold</strong>
                    <span className="rank-track">
                      <i style={{ width: `${Math.max((p.unitsSold / (top[0]?.unitsSold || 1)) * 100, 4)}%` }} />
                    </span>
                  </div>
                ))
              ) : (
                <EmptyState title="No sales in this period" description="Completed sales will appear here." />
              )}
            </section>

            <section className="panel detail-card">
              <div className="panel-heading">
                <div>
                  <h2>Income by payment method</h2>
                  <p>Repair payments and sales together</p>
                </div>
              </div>
              {methods.length ? (
                methods.map(m => (
                  <div className="tech-row" key={m.method}>
                    <div className="cell-stack">
                      <strong>{METHOD_LABELS[m.method] ?? m.method}</strong>
                      <small>{money(m.total)}</small>
                    </div>
                    <div className="tech-track">
                      <i style={{ width: `${(m.total / methodMax) * 100}%` }} />
                    </div>
                  </div>
                ))
              ) : (
                <EmptyState title="No income in this period" description="Payments and sales will appear here." />
              )}
            </section>

            <section className="panel detail-card">
              <div className="panel-heading">
                <div>
                  <h2>Repairs by technician</h2>
                  <p>Tickets received in this period, and how many are repaired</p>
                </div>
              </div>
              {technicians.length ? (
                technicians.map(t => (
                  <div className="tech-row" key={t.technician}>
                    <span className="customer-avatar">{initials(t.technician)}</span>
                    <div className="cell-stack">
                      <strong>{t.technician}</strong>
                      <small>
                        {t.received} received · {t.completed} completed
                      </small>
                    </div>
                    <div className="tech-track">
                      <i style={{ width: `${t.received ? (t.completed / t.received) * 100 : 0}%` }} />
                    </div>
                  </div>
                ))
              ) : (
                <EmptyState title="No repairs in this period" description="New repair tickets will appear here." />
              )}
            </section>
          </div>
        </>
      )}
    </>
  )
}