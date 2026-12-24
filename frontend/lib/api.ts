import type { AuditLog, Customer, Product, Sale, SaleItem, Settings, StockMovement, Ticket, TicketPart, TicketStatus, User } from "@/types"
import { ApiError, http } from "@/lib/http"

// ---------- small helpers ----------

// Turns an empty form field into null, which the backend accepts for optional values
const blank = (v: unknown): string | null => {
  const t = typeof v === "string" ? v.trim() : ""
  return t === "" ? null : t
}

async function emptyIfForbidden<T>(load: () => Promise<T[]>): Promise<T[]> {
  try {
    return await load()
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) return []
    throw error
  }
}

// ---------- mappers: backend shape -> the shape the screens expect ----------

const mapUser = (u: any): User => ({
  id: u.id,
  name: u.name,
  email: u.email ?? "",
  role: u.role,
  active: u.active ?? true,
  createdAt: u.createdAt ?? "",
})

const mapCustomer = (c: any): Customer => ({
  id: c.id,
  name: c.name,
  phone: c.phone,
  email: c.email ?? "",
  address: c.address ?? "",
  createdAt: c.createdAt,
})

const mapTicket = (t: any): Ticket => ({
  id: t.id,
  ticketNo: t.ticketNo,
  customerId: t.customerId,
  customerName: t.customerName ?? "",
  customerPhone: t.customerPhone ?? "",
  deviceBrand: t.deviceBrand,
  deviceModel: t.deviceModel,
  imei: t.imei ?? "",
  reportedFault: t.reportedFault,
  accessoriesLeft: t.accessoriesLeft ?? "",
  status: t.status,
  priority: t.priority,
  estimatedCost: t.estimatedCost,
  deposit: t.totalPaid, // a deposit is simply the first payment
  totalPaid: t.totalPaid,
  balance: t.balance,
  technicianId: t.technicianId ?? "",
  technicianName: t.technicianName ?? "",
  notes: t.notes ?? "",
  dateIn: t.dateIn,
  expectedDate: t.expectedDate ?? "",
  dateOut: t.dateOut ?? "",
})

const mapProduct = (p: any): Product => ({
  id: p.id,
  sku: p.sku,
  name: p.name,
  category: p.category,
  type: p.type,
  costPrice: p.costPrice, // undefined for staff
  sellingPrice: p.sellingPrice,
  stockQty: p.stockQty,
  reorderLevel: p.reorderLevel,
  active: p.active,
  imageUrl: p.imageUrl ?? "",
})

const mapSaleItem = (i: any): SaleItem => ({
  productId: i.productId,
  name: i.name,
  quantity: i.quantity,
  unitPrice: i.unitPrice,
})

const mapSale = (s: any): Sale => {
  const items: SaleItem[] = (s.items ?? []).map(mapSaleItem)
  return {
    id: s.id,
    receiptNo: s.receiptNo,
    customerId: s.customerId ?? undefined,
    customerName: s.customerName ?? "",
    items,
    itemCount: s.itemCount ?? items.reduce((n, i) => n + i.quantity, 0),
    subtotal: s.subtotal,
    discount: s.discount,
    total: s.total,
    paymentMethod: s.paymentMethod,
    cashierId: s.cashierId ?? "",
    cashierName: s.cashierName ?? "",
    createdAt: s.createdAt,
    voided: Boolean(s.voided),
    voidReason: s.voidReason ?? "",
    voidedAt: s.voidedAt ?? "",
  }
}

const mapSettings = (s: any): Settings => ({
  shopName: s.shopName ?? "",
  address: s.address ?? "",
  phone: s.phone ?? "",
  receiptFooter: s.receiptFooter ?? "",
  lowStockThreshold: s.lowStockThreshold ?? 5,
})

// ---------- audit log: turn the stored JSON into readable text ----------

const AUDIT_LABELS: Record<string, string> = {
  login: "Signed in",
  login_failed: "Failed sign-in attempt",
  change_password: "Changed password",
  reset_password: "Reset a password",
  status_change: "Changed repair status",
  add_part: "Added a part to a repair",
  remove_part: "Removed a part from a repair",
  payment: "Recorded a payment",
  restock: "Restocked a product",
  stock_adjustment: "Adjusted stock",
  sale: "Completed a sale",
  void_sale: "Voided a sale",
}

const auditLabel = (action: string, entity: string) => {
  if (action === "create") return `Created ${entity}`
  if (action === "update") return `Updated ${entity}`
  return AUDIT_LABELS[action] ?? action.replace(/_/g, " ")
}

const naira = (n: unknown) => (typeof n === "number" ? `₦${n.toLocaleString("en-NG")}` : "")
const words = (s: unknown) => (typeof s === "string" ? s.replace(/_/g, " ") : "")

function auditDetails(action: string, d: Record<string, any> | null): string {
  if (!d) return ""
  switch (action) {
    case "status_change":
      return `${words(d.from)} → ${words(d.to)}`
    case "payment":
      return [naira(d.amount), d.method ? `via ${d.method}` : "", d.ticketNo].filter(Boolean).join(" · ")
    case "sale":
      return [d.receiptNo, naira(d.total), d.paymentMethod].filter(Boolean).join(" · ")
    case "void_sale":
      return [d.receiptNo, naira(d.total), d.reason].filter(Boolean).join(" · ")
    case "add_part":
    case "remove_part":
      return [`${d.quantity ?? ""} × part`, d.ticketNo].filter(Boolean).join(" on ")
    case "restock":
      return [`+${d.quantity}`, d.reference].filter(Boolean).join(" · ")
    case "stock_adjustment":
      return [`${d.quantity}`, d.reason].filter(Boolean).join(" · ")
    case "login_failed":
      return typeof d.email === "string" ? d.email : ""
    case "login":
    case "change_password":
    case "reset_password":
      return ""
    default: {
      const main = d.name ?? d.ticketNo ?? d.sku ?? d.receiptNo
      if (main) return String(main)
      if (Array.isArray(d.fields)) return `Changed: ${d.fields.join(", ")}`
      return ""
    }
  }
}

// ---------- dashboard ----------

export async function getDashboardStats() {
  const d = await http<{
    stats: { todayIncome?: number; repairsReceivedToday: number; repairsCompletedToday: number; lowStockCount: number }
    repairsByStatus: { status: string; count: number }[]
    incomeLast7Days?: { date: string; repairs: number; sales: number; total: number }[]
  }>("/dashboard")
  return {
    income: d.stats.todayIncome ?? 0,
    received: d.stats.repairsReceivedToday,
    completed: d.stats.repairsCompletedToday,
    lowStock: d.stats.lowStockCount,
    hasIncome: d.stats.todayIncome !== undefined, // false for staff accounts
    series: d.incomeLast7Days ?? [],
    byStatus: d.repairsByStatus,
  }
}

// ---------- tickets ----------

export async function getTickets(filters: { search?: string; status?: string; priority?: string } = {}) {
  const { tickets } = await http<{ tickets: any[] }>("/tickets", {
    query: { status: filters.status, priority: filters.priority, search: filters.search, limit: 100 },
  })
  return tickets.map(mapTicket)
}

export async function getTicketById(id: string) {
  const { ticket } = await http<{ ticket: any }>(`/tickets/${id}`)
  return mapTicket(ticket)
}

export async function createTicket(data: Partial<Ticket>) {
  const estimatedCost = Number(data.estimatedCost) || 0
  const deposit = Number(data.deposit) || 0
  if (deposit < 0) throw new ApiError(400, "The deposit cannot be negative")
  if (deposit > estimatedCost) throw new ApiError(400, "The deposit cannot be more than the estimated cost")

  const { ticket } = await http<{ ticket: any }>("/tickets", {
    method: "POST",
    body: {
      customerId: data.customerId,
      deviceBrand: data.deviceBrand,
      deviceModel: data.deviceModel?.trim(),
      imei: blank(data.imei),
      reportedFault: data.reportedFault?.trim(),
      accessoriesLeft: blank(data.accessoriesLeft),
      priority: data.priority ?? "normal",
      estimatedCost,
      technicianId: blank(data.technicianId),
      notes: blank(data.notes),
      expectedDate: blank(data.expectedDate),
    },
  })

  // A deposit is recorded as the first (cash) payment on the new ticket
  if (deposit > 0) {
    try {
      await http(`/tickets/${ticket.id}/payments`, { method: "POST", body: { amount: deposit, method: "cash" } })
    } catch (error) {
      const reason = error instanceof Error ? error.message : "unknown error"
      throw new ApiError(0, `Ticket ${ticket.ticketNo} was created, but the deposit could not be recorded: ${reason}`)
    }
  }
  return getTicketById(ticket.id)
}

export async function updateTicket(id: string, data: Partial<Ticket>) {
  const body: Record<string, unknown> = {}
  if (data.deviceBrand !== undefined) body.deviceBrand = data.deviceBrand
  if (data.deviceModel !== undefined) body.deviceModel = data.deviceModel
  if (data.imei !== undefined) body.imei = blank(data.imei)
  if (data.reportedFault !== undefined) body.reportedFault = data.reportedFault
  if (data.accessoriesLeft !== undefined) body.accessoriesLeft = blank(data.accessoriesLeft)
  if (data.priority !== undefined) body.priority = data.priority
  if (data.estimatedCost !== undefined) body.estimatedCost = Number(data.estimatedCost)
  if (data.technicianId !== undefined) body.technicianId = blank(data.technicianId)
  if (data.notes !== undefined) body.notes = blank(data.notes)
  if (data.expectedDate !== undefined) body.expectedDate = blank(data.expectedDate)
  const { ticket } = await http<{ ticket: any }>(`/tickets/${id}`, { method: "PATCH", body })
  return mapTicket(ticket)
}

export async function updateTicketStatus(id: string, status: TicketStatus) {
  const { ticket } = await http<{ ticket: any }>(`/tickets/${id}/status`, { method: "PATCH", body: { status } })
  return mapTicket(ticket)
}

export async function addTicketPart(ticketId: string, data: { productId: string; quantity: number }) {
  const { part } = await http<{ part: any }>(`/tickets/${ticketId}/parts`, { method: "POST", body: data })
  const mapped: TicketPart = {
    id: part.id,
    ticketId,
    productId: part.productId,
    quantity: part.quantity,
    unitPrice: part.unitPrice,
  }
  return mapped
}

export async function addPayment(ticketId: string, data: { amount: number; method: string }) {
  const { ticket } = await http<{ ticket: any }>(`/tickets/${ticketId}/payments`, { method: "POST", body: data })
  return mapTicket(ticket)
}

// ---------- customers ----------

export async function getCustomers(search = "") {
  const { customers } = await http<{ customers: any[] }>("/customers", { query: { search } })
  return customers.map(mapCustomer)
}

export async function getCustomerById(id: string) {
  const { customer } = await http<{ customer: any }>(`/customers/${id}`)
  return mapCustomer(customer)
}

export async function createCustomer(data: Partial<Customer>) {
  const { customer } = await http<{ customer: any }>("/customers", {
    method: "POST",
    body: { name: data.name?.trim(), phone: data.phone?.trim(), email: blank(data.email), address: blank(data.address) },
  })
  return mapCustomer(customer)
}

export async function updateCustomer(id: string, data: Partial<Customer>) {
  const body: Record<string, unknown> = {}
  if (data.name !== undefined) body.name = data.name.trim()
  if (data.phone !== undefined) body.phone = data.phone.trim()
  if (data.email !== undefined) body.email = blank(data.email)
  if (data.address !== undefined) body.address = blank(data.address)
  const { customer } = await http<{ customer: any }>(`/customers/${id}`, { method: "PATCH", body })
  return mapCustomer(customer)
}

// ---------- products and stock ----------

export async function getProducts(filters: { search?: string; category?: string } = {}) {
  const { products } = await http<{ products: any[] }>("/products", {
    query: { search: filters.search, category: filters.category, limit: 200 },
  })
  return products.map(mapProduct)
}

export async function createProduct(data: Partial<Product>) {
  const sku = blank(data.sku) ?? `RD-${Date.now().toString().slice(-6)}`
  const { product } = await http<{ product: any }>("/products", {
    method: "POST",
    body: {
      sku,
      name: data.name?.trim(),
      category: data.category?.trim(),
      type: data.type ?? "accessory",
      costPrice: Number(data.costPrice) || 0,
      sellingPrice: Number(data.sellingPrice) || 0,
      reorderLevel: Number(data.reorderLevel) || 0,
      initialStock: Number(data.stockQty) || 0,
    },
  })
  return mapProduct(product)
}

export async function updateProduct(id: string, data: Partial<Product>) {
  const body: Record<string, unknown> = {}
  if (data.sku !== undefined) body.sku = data.sku
  if (data.name !== undefined) body.name = data.name
  if (data.category !== undefined) body.category = data.category
  if (data.type !== undefined) body.type = data.type
  if (data.costPrice !== undefined) body.costPrice = Number(data.costPrice)
  if (data.sellingPrice !== undefined) body.sellingPrice = Number(data.sellingPrice)
  if (data.reorderLevel !== undefined) body.reorderLevel = Number(data.reorderLevel)
  if (data.active !== undefined) body.active = data.active
  const { product } = await http<{ product: any }>(`/products/${id}`, { method: "PATCH", body })
  return mapProduct(product)
}

export async function restockProduct(id: string, quantity: number) {
  const { product } = await http<{ product: any }>(`/products/${id}/restock`, { method: "POST", body: { quantity } })
  return mapProduct(product)
}

export async function getStockMovements(_filters: { search?: string } = {}): Promise<StockMovement[]> {
  const { movements } = await http<{ movements: any[] }>("/products/movements", { query: { limit: 200 } })
  return movements.map((m) => ({
    id: m.id,
    productId: m.productId,
    productName: m.productName ?? "",
    type: m.type,
    quantity: m.quantity,
    reference: m.reference ?? "",
    userId: "",
    userName: m.userName ?? "",
    createdAt: m.createdAt,
  }))
}

// ---------- sales ----------

export async function createSale(data: {
  items: { productId: string; quantity: number }[]
  discount: number
  paymentMethod: Sale["paymentMethod"]
  customerId?: string
}) {
  const { sale } = await http<{ sale: any }>("/sales", {
    method: "POST",
    body: {
      items: data.items,
      discount: Number(data.discount) || 0,
      paymentMethod: data.paymentMethod,
      customerId: data.customerId ?? null,
    },
  })
  return mapSale(sale)
}

export async function getSales(_filters: { search?: string } = {}) {
  const { sales } = await http<{ sales: any[] }>("/sales", { query: { limit: 100 } })
  return sales.map(mapSale)
}

export async function getSaleById(id: string) {
  const { sale } = await http<{ sale: any }>(`/sales/${id}`)
  return mapSale(sale)
}

export async function voidSale(id: string, reason: string) {
  const { sale } = await http<{ sale: any }>(`/sales/${id}/void`, { method: "POST", body: { reason } })
  return mapSale(sale)
}

// ---------- reports (used by the reports view in stage 2) ----------

export type ReportData = {
  range: { from: string; to: string }
  summary: { repairsIncome: number; salesIncome: number; totalIncome: number; paymentsCount: number; salesCount: number }
  byMethod: { method: string; total: number }[]
  topProducts: { productId: string; name: string; unitsSold: number; revenue: number }[]
  technicians: { technician: string; received: number; completed: number }[]
}

export function getReports(range: { from?: string; to?: string } = {}) {
  return http<ReportData>("/reports", { query: range })
}

// ---------- users ----------

export async function getUsers(): Promise<User[]> {
  try {
    const { users } = await http<{ users: any[] }>("/users")
    return users.map(mapUser)
  } catch (error) {
    // Staff cannot list accounts, but may see names for the technician dropdown
    if (error instanceof ApiError && error.status === 403) {
      const { users } = await http<{ users: any[] }>("/users/options")
      return users.map((u) => mapUser({ ...u, role: "staff" }))
    }
    throw error
  }
}

export async function createUser(data: Partial<User> & { password?: string }) {
  const { user } = await http<{ user: any }>("/users", {
    method: "POST",
    body: { name: data.name?.trim(), email: data.email?.trim().toLowerCase(), role: data.role ?? "staff", password: data.password },
  })
  return mapUser(user)
}

export async function updateUser(id: string, data: Partial<User>) {
  const body: Record<string, unknown> = {}
  if (data.name !== undefined) body.name = data.name
  if (data.email !== undefined) body.email = data.email
  if (data.role !== undefined) body.role = data.role
  if (data.active !== undefined) body.active = data.active
  const { user } = await http<{ user: any }>(`/users/${id}`, { method: "PATCH", body })
  return mapUser(user)
}

// ---------- audit log (owner only) ----------

export async function getAuditLogs(_filters: { search?: string } = {}): Promise<AuditLog[]> {
  const rows = await emptyIfForbidden(async () => {
    const { logs } = await http<{ logs: any[] }>("/audit-logs", { query: { limit: 200 } })
    return logs
  })
  return rows.map((a) => ({
    id: a.id,
    userId: a.userId ?? "",
    userName: a.userName ?? "System",
    action: auditLabel(a.action, a.entity),
    entity: a.entity,
    entityId: a.entityId ?? "",
    details: auditDetails(a.action, a.details),
    createdAt: a.createdAt,
  }))
}

// ---------- settings ----------

export async function getSettings() {
  const { settings } = await http<{ settings: any }>("/settings")
  return mapSettings(settings)
}

export async function updateSettings(data: Partial<Settings>) {
  const { settings } = await http<{ settings: any }>("/settings", {
    method: "PATCH",
    body: {
      shopName: data.shopName?.trim(),
      address: data.address?.trim(),
      phone: data.phone?.trim(),
      receiptFooter: data.receiptFooter?.trim(),
      lowStockThreshold: data.lowStockThreshold,
    },
  })
  return mapSettings(settings)
}

// ---------- ticket parts and payments (shown on the ticket page) ----------

export type PartLine = {
  id: string
  productId: string
  productName: string
  sku: string
  quantity: number
  unitPrice: number
  lineTotal: number
}

export type PaymentLine = { id: string; amount: number; method: string; receivedBy: string; createdAt: string }

export async function getTicketParts(ticketId: string): Promise<PartLine[]> {
  const { parts } = await http<{ parts: PartLine[] }>(`/tickets/${ticketId}/parts`)
  return parts
}

export async function getTicketPayments(ticketId: string): Promise<PaymentLine[]> {
  const { payments } = await http<{ payments: any[] }>(`/tickets/${ticketId}/payments`)
  return payments.map((p) => ({
    id: p.id,
    amount: p.amount,
    method: p.method,
    receivedBy: p.receivedBy ?? "",
    createdAt: p.createdAt,
  }))
}