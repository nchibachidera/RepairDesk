export type User = { id: string; name: string; email: string; role: "owner" | "staff"; active: boolean; createdAt: string }
export type Customer = { id: string; name: string; phone: string; email: string; address: string; createdAt: string }
export type TicketStatus = "received" | "diagnosing" | "awaiting_parts" | "repaired" | "collected" | "cancelled"
export type Ticket = {
  id: string; ticketNo: string; customerId: string; customerName?: string; customerPhone?: string
  deviceBrand: string; deviceModel: string; imei: string; reportedFault: string; accessoriesLeft: string
  status: TicketStatus; priority: "normal" | "urgent"
  estimatedCost: number; deposit: number; totalPaid: number; balance: number
  technicianId: string; technicianName?: string; notes: string
  dateIn: string; expectedDate: string; dateOut: string
}
export type TicketPart = { id: string; ticketId: string; productId: string; quantity: number; unitPrice: number }
export type Product = {
  id: string; sku: string; name: string; category: string; type: "accessory" | "spare_part"
  costPrice?: number // staff accounts do not receive the cost price
  sellingPrice: number; stockQty: number; reorderLevel: number; active: boolean; imageUrl?: string
}
export type StockMovement = {
  id: string; productId: string; productName?: string
  type: "restock" | "sale" | "repair_use" | "adjustment"
  quantity: number // negative when stock leaves, positive when it comes in
  reference: string; userId: string; userName?: string; createdAt: string
}
export type SaleItem = { productId: string; name: string; quantity: number; unitPrice: number }
export type Sale = {
  id: string; receiptNo: string; customerId?: string; customerName?: string
  items: SaleItem[]; itemCount?: number
  subtotal: number; discount: number; total: number
  paymentMethod: "cash" | "transfer" | "pos"
  cashierId: string; cashierName?: string; createdAt: string
  voided?: boolean; voidReason?: string; voidedAt?: string
}
export type Payment = { id: string; ticketId: string; amount: number; method: string; createdAt: string }
export type AuditLog = { id: string; userId: string; userName?: string; action: string; entity: string; entityId: string; details: string; createdAt: string }
export type Settings = { shopName: string; address: string; phone: string; receiptFooter: string; lowStockThreshold: number }