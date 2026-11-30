import type { AuditLog, Customer, Product, Sale, Settings, StockMovement, Ticket, TicketPart, TicketStatus, User } from "@/types"
import * as db from "@/lib/mockData"
const delay = <T,>(value: T): Promise<T> => new Promise(resolve => setTimeout(() => resolve(value), 180))
let currentUser: User | null = null
const currentUserId = () => currentUser?.id ?? db.users[0].id
const audit = (action: string, entity: string, entityId: string, details: string) => db.auditLogs.unshift({id:`a${Date.now()}`,userId:currentUserId(),action,entity,entityId,details,createdAt:new Date().toISOString()})
// TODO: replace with real API call
export async function login(email: string, password: string) {
  const account = db.demoAccounts.find(item => item.email === email.trim().toLowerCase() && item.password === password)
  const user = account && db.users.find(item => item.id === account.userId && item.active)
  if (!user) throw new Error("Invalid email or password.")
  currentUser = user
  return delay(user)
}
export function setCurrentUser(user: User | null) { currentUser = user }
// TODO: replace with real API call
export async function getCurrentUser() { return delay(currentUser) }
// TODO: replace with real API call
export async function getDashboardStats() { const today=new Date().toDateString();return delay({income:db.sales.filter(s=>new Date(s.createdAt).toDateString()===today).reduce((a,s)=>a+s.total,0)+db.payments.filter(p=>new Date(p.createdAt).toDateString()===today).reduce((a,p)=>a+p.amount,0),received:db.tickets.filter(t=>new Date(t.dateIn).toDateString()===today).length,completed:db.tickets.filter(t=>t.status==="repaired"&&new Date(t.dateIn).toDateString()===today).length,lowStock:db.products.filter(p=>p.stockQty<=p.reorderLevel).length}) }
// TODO: replace with real API call
export async function getTickets(filters: {search?:string;status?:string;priority?:string}={}) { return delay(db.tickets.filter(t=>{const c=db.customers.find(x=>x.id===t.customerId);return (!filters.search||`${t.ticketNo} ${t.deviceModel} ${t.reportedFault} ${c?.name}`.toLowerCase().includes(filters.search.toLowerCase()))&&(!filters.status||t.status===filters.status)&&(!filters.priority||t.priority===filters.priority)})) }
// TODO: replace with real API call
export async function getTicketById(id:string) { const t=db.tickets.find(x=>x.id===id);return delay(t?{...t,customer:db.customers.find(c=>c.id===t.customerId),technician:db.users.find(u=>u.id===t.technicianId)}:undefined) }
// TODO: replace with real API call
export async function createTicket(data:Partial<Ticket>) { const cost=Number(data.estimatedCost)||0,deposit=Number(data.deposit)||0;const t:Ticket={id:`t${Date.now()}`,ticketNo:`RPR-${String(Date.now()).slice(-6)}`,customerId:data.customerId||db.customers[0].id,deviceBrand:data.deviceBrand||"Tecno",deviceModel:data.deviceModel||"",imei:data.imei||"",reportedFault:data.reportedFault||"",accessoriesLeft:data.accessoriesLeft||"Phone only",status:"received",priority:data.priority||"normal",estimatedCost:cost,deposit,totalPaid:deposit,balance:cost-deposit,technicianId:data.technicianId||db.users[1].id,notes:data.notes||"",dateIn:new Date().toISOString(),expectedDate:data.expectedDate||"",dateOut:""};db.tickets.unshift(t);audit("Created ticket","Ticket",t.id,`Created ${t.ticketNo}`);return delay(t) }
// TODO: replace with real API call
export async function updateTicket(id:string,data:Partial<Ticket>) { const t=db.tickets.find(x=>x.id===id);if(t)Object.assign(t,data);return delay(t) }
// TODO: replace with real API call
export async function updateTicketStatus(id:string,status:TicketStatus) { const t=db.tickets.find(x=>x.id===id);if(t){t.status=status;if(status==="collected")t.dateOut=new Date().toISOString();audit("Updated repair status","Ticket",id,`Status changed to ${status}`)}return delay(t) }
// TODO: replace with real API call
export async function addTicketPart(ticketId:string,data:{productId:string;quantity:number}) {const p=db.products.find(x=>x.id===data.productId);if(!Number.isInteger(data.quantity)||data.quantity<1)throw new Error("Quantity must be a positive whole number.");if(!p||p.stockQty<data.quantity)throw new Error("This part does not have enough stock.");p.stockQty-=data.quantity;const part:TicketPart={id:`tp${Date.now()}`,ticketId,productId:p.id,quantity:data.quantity,unitPrice:p.sellingPrice};db.ticketParts.unshift(part);db.stockMovements.unshift({id:`m${Date.now()}`,productId:p.id,type:"repair_use",quantity:data.quantity,reference:ticketId,userId:currentUserId(),createdAt:new Date().toISOString()});audit("Used part","Ticket",ticketId,`${data.quantity} × ${p.name}`);return delay(part)}
// TODO: replace with real API call
export async function addPayment(ticketId:string,data:{amount:number;method:string}) {const t=db.tickets.find(x=>x.id===ticketId);if(!Number.isFinite(data.amount)||data.amount<=0)throw new Error("Payment amount must be greater than zero.");if(!t)throw new Error("Repair ticket not found.");if(data.amount>t.balance)throw new Error("Payment cannot exceed the outstanding balance.");t.totalPaid+=data.amount;t.balance=Math.max(0,t.estimatedCost-t.totalPaid);db.payments.unshift({id:`pay${Date.now()}`,ticketId,amount:data.amount,method:data.method,createdAt:new Date().toISOString()});audit("Recorded payment","Ticket",ticketId,`₦${data.amount.toLocaleString()} received`);return delay(t)}
// TODO: replace with real API call
export async function getCustomers(search="") {return delay(db.customers.filter(c=>`${c.name} ${c.phone} ${c.email}`.toLowerCase().includes(search.toLowerCase())))}
// TODO: replace with real API call
export async function getCustomerById(id:string) {const c=db.customers.find(x=>x.id===id);return delay(c?{...c,tickets:db.tickets.filter(t=>t.customerId===id),sales:db.sales.filter(s=>s.customerId===id)}:undefined)}
// TODO: replace with real API call
export async function createCustomer(data:Partial<Customer>) {const c:Customer={id:`c${Date.now()}`,name:data.name||"New customer",phone:data.phone||"",email:data.email||"",address:data.address||"",createdAt:new Date().toISOString()};db.customers.unshift(c);audit("Created customer","Customer",c.id,c.name);return delay(c)}
// TODO: replace with real API call
export async function updateCustomer(id:string,data:Partial<Customer>) {const c=db.customers.find(x=>x.id===id);if(c)Object.assign(c,data);return delay(c)}
// TODO: replace with real API call
export async function getProducts(filters:{search?:string;category?:string}={}) {return delay(db.products.filter(p=>p.active&&(!filters.search||`${p.name} ${p.sku}`.toLowerCase().includes(filters.search.toLowerCase()))&&(!filters.category||p.category===filters.category)))}
// TODO: replace with real API call
export async function createProduct(data:Partial<Product>) {const p:Product={id:`p${Date.now()}`,sku:data.sku||`RD-${Date.now().toString().slice(-4)}`,name:data.name||"New product",category:data.category||"Accessories",type:data.type||"accessory",costPrice:Number(data.costPrice)||0,sellingPrice:Number(data.sellingPrice)||0,stockQty:Number(data.stockQty)||0,reorderLevel:Number(data.reorderLevel)||5,active:true};db.products.unshift(p);audit("Created product","Product",p.id,p.name);return delay(p)}
// TODO: replace with real API call
export async function updateProduct(id:string,data:Partial<Product>) {const p=db.products.find(x=>x.id===id);if(p)Object.assign(p,data);return delay(p)}
// TODO: replace with real API call
export async function restockProduct(id:string,quantity:number) {const p=db.products.find(x=>x.id===id);if(p){p.stockQty+=quantity;db.stockMovements.unshift({id:`m${Date.now()}`,productId:id,type:"restock",quantity,reference:`PO-${Date.now().toString().slice(-5)}`,userId:currentUserId(),createdAt:new Date().toISOString()});audit("Restocked product","Product",id,`${quantity} units added`)}return delay(p)}
// TODO: replace with real API call
export async function getStockMovements(filters:{search?:string}={}) {return delay(db.stockMovements.filter(m=>!filters.search||`${m.reference} ${db.products.find(p=>p.id===m.productId)?.name}`.toLowerCase().includes(filters.search.toLowerCase())))}
// TODO: replace with real API call
export async function createSale(data:{items:{productId:string;quantity:number}[];discount:number;paymentMethod:Sale["paymentMethod"];customerId?:string}) {if(!data.items.length)throw new Error("Add at least one product to the sale.");if(!Number.isFinite(data.discount)||data.discount<0)throw new Error("Discount must be zero or greater.");const quantities=new Map<string,number>();for(const item of data.items){if(!Number.isInteger(item.quantity)||item.quantity<1)throw new Error("Product quantities must be positive whole numbers.");quantities.set(item.productId,(quantities.get(item.productId)||0)+item.quantity)}const items=[...quantities].map(([productId,quantity])=>{const p=db.products.find(x=>x.id===productId);if(!p||p.stockQty<quantity)throw new Error("One or more products do not have enough stock.");return {productId:p.id,name:p.name,quantity,unitPrice:p.sellingPrice}});const subtotal=items.reduce((n,i)=>n+i.quantity*i.unitPrice,0);if(data.discount>subtotal)throw new Error("Discount cannot exceed the subtotal.");items.forEach(i=>{const p=db.products.find(x=>x.id===i.productId)!;p.stockQty-=i.quantity;db.stockMovements.unshift({id:`m${Date.now()}${i.productId}`,productId:p.id,type:"sale",quantity:i.quantity,reference:`RCP-${Date.now().toString().slice(-5)}`,userId:currentUserId(),createdAt:new Date().toISOString()})});const sale:Sale={id:`s${Date.now()}`,receiptNo:`RCP-${String(Date.now()).slice(-5)}`,customerId:data.customerId,items,subtotal,discount:data.discount,total:subtotal-data.discount,paymentMethod:data.paymentMethod,cashierId:currentUserId(),createdAt:new Date().toISOString()};db.sales.unshift(sale);audit("Completed sale","Sale",sale.id,"POS checkout completed");return delay(sale)}
// TODO: replace with real API call
export async function getSales(filters:{search?:string}={}) {return delay(db.sales.filter(s=>!filters.search||`${s.receiptNo} ${db.users.find(u=>u.id===s.cashierId)?.name}`.toLowerCase().includes(filters.search.toLowerCase())))}
// TODO: replace with real API call
export async function getSaleById(id:string) {return delay(db.sales.find(x=>x.id===id||x.receiptNo===id))}
// TODO: replace with real API call
export async function getReports(_range?:unknown) {return delay({sales:db.sales,tickets:db.tickets,products:db.products,users:db.users})}
// TODO: replace with real API call
export async function getUsers() {return delay(db.users)}
// TODO: replace with real API call
export async function createUser(data:Partial<User>) {const u:User={id:`u${Date.now()}`,name:data.name||"New staff",email:data.email||"",role:data.role||"staff",active:true,createdAt:new Date().toISOString()};db.users.push(u);audit("Created user","User",u.id,u.name);return delay(u)}
// TODO: replace with real API call
export async function updateUser(id:string,data:Partial<User>) {const u=db.users.find(x=>x.id===id);if(u)Object.assign(u,data);return delay(u)}
// TODO: replace with real API call
export async function getAuditLogs(filters:{search?:string}={}) {return delay(db.auditLogs.filter(a=>!filters.search||`${a.action} ${a.details} ${db.users.find(u=>u.id===a.userId)?.name}`.toLowerCase().includes(filters.search.toLowerCase())))}
// TODO: replace with real API call
export async function getSettings() {return delay(db.settings)}
// TODO: replace with real API call
export async function updateSettings(data:Partial<Settings>) {Object.assign(db.settings,data);return delay(db.settings)}
