import { RequestHandler } from "express";
import { pool } from "../db/pool";
import { AppError } from "../utils/appError";
import { reportQuerySchema } from "../validators/reports.validator";

const TZ = "Africa/Lagos";
const ACTIVE_STATUSES = ["received", "diagnosing", "awaiting_parts", "repaired"] as const;

function todayInLagos(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: TZ }); // YYYY-MM-DD
}

function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}

const round2 = (n: number) => Math.round(n * 100) / 100;

// ---------- Dashboard (owner and staff; income is owner only) ----------

export const dashboard: RequestHandler = async (req, res) => {
  const isOwner = req.user!.role === "owner";
  const today = "(now() AT TIME ZONE $1::text)::date";

  const [received, completed, lowCount, byStatus, recent, lowList, income] = await Promise.all([
    pool.query(
      `SELECT COUNT(*)::int AS n FROM tickets
       WHERE (date_in AT TIME ZONE $1::text)::date = ${today}`,
      [TZ]
    ),
    pool.query(
      `SELECT COUNT(DISTINCT entity_id)::int AS n FROM audit_logs
       WHERE action = 'status_change' AND entity = 'ticket'
         AND details->>'to' = 'repaired'
         AND (created_at AT TIME ZONE $1::text)::date = ${today}`,
      [TZ]
    ),
    pool.query(
      `SELECT COUNT(*)::int AS n FROM products
       WHERE active = TRUE AND stock_qty <= reorder_level`
    ),
    pool.query(`SELECT status, COUNT(*)::int AS count FROM tickets GROUP BY status`),
    pool.query(
      `SELECT t.id,
              t.ticket_no AS "ticketNo",
              c.name AS "customerName",
              (t.device_brand || ' ' || t.device_model) AS device,
              t.status,
              t.priority,
              (t.estimated_cost - COALESCE(p.paid, 0))::float8 AS balance,
              t.date_in AS "dateIn"
       FROM tickets t
       JOIN customers c ON c.id = t.customer_id
       LEFT JOIN (SELECT ticket_id, SUM(amount) AS paid FROM payments GROUP BY ticket_id) p
         ON p.ticket_id = t.id
       ORDER BY t.date_in DESC
       LIMIT 8`
    ),
    pool.query(
      `SELECT id, sku, name, stock_qty AS "stockQty", reorder_level AS "reorderLevel"
       FROM products
       WHERE active = TRUE AND stock_qty <= reorder_level
       ORDER BY stock_qty ASC, name ASC
       LIMIT 10`
    ),
    isOwner
      ? pool.query(
          `WITH today AS (SELECT ${today} AS d),
                days AS (SELECT (today.d - n) AS day FROM today, generate_series(0, 6) AS n),
                pay AS (SELECT (created_at AT TIME ZONE $1::text)::date AS day, SUM(amount) AS total
                        FROM payments GROUP BY 1),
                sal AS (SELECT (created_at AT TIME ZONE $1::text)::date AS day, SUM(total) AS total
                        FROM sales WHERE voided_at IS NULL GROUP BY 1)
           SELECT to_char(days.day, 'YYYY-MM-DD') AS date,
                  COALESCE(pay.total, 0)::float8 AS repairs,
                  COALESCE(sal.total, 0)::float8 AS sales,
                  (COALESCE(pay.total, 0) + COALESCE(sal.total, 0))::float8 AS total
           FROM days
           LEFT JOIN pay ON pay.day = days.day
           LEFT JOIN sal ON sal.day = days.day
           ORDER BY days.day`,
          [TZ]
        )
      : Promise.resolve(null),
  ]);

  const statusCounts = new Map<string, number>(byStatus.rows.map((r) => [r.status, r.count]));
  const repairsByStatus = ACTIVE_STATUSES.map((status) => ({
    status,
    count: statusCounts.get(status) ?? 0,
  }));

  const stats: Record<string, number> = {
    repairsReceivedToday: received.rows[0].n,
    repairsCompletedToday: completed.rows[0].n,
    lowStockCount: lowCount.rows[0].n,
  };

  const body: Record<string, unknown> = {
    stats,
    repairsByStatus,
    recentTickets: recent.rows,
    lowStock: lowList.rows,
  };

  if (isOwner && income) {
    const days = income.rows;
    stats.todayIncome = days[days.length - 1]?.total ?? 0;
    body.incomeLast7Days = days;
  }

  res.json(body);
};

// ---------- Reports (owner only) ----------

export const report: RequestHandler = async (req, res) => {
  const query = reportQuerySchema.parse(req.query);
  const to = query.to ?? todayInLagos();
  const from = query.from ?? shiftDate(to, -29);

  if (from > to) throw new AppError(400, "'from' must not be after 'to'");
  if (daysBetween(from, to) > 366) throw new AppError(400, "The date range cannot be longer than one year");

  // Turn the two dates into exact start and end moments in Nigerian time
  const range = await pool.query(
    `SELECT (($1::date)::timestamp AT TIME ZONE $3::text) AS start_ts,
            (($2::date + 1)::timestamp AT TIME ZONE $3::text) AS end_ts`,
    [from, to, TZ]
  );
  const { start_ts: start, end_ts: end } = range.rows[0];
  const window = [start, end];

  const [pay, sal, methods, top, techs] = await Promise.all([
    pool.query(
      `SELECT COALESCE(SUM(amount), 0)::float8 AS total, COUNT(*)::int AS count
       FROM payments WHERE created_at >= $1 AND created_at < $2`,
      window
    ),
    pool.query(
      `SELECT COALESCE(SUM(total), 0)::float8 AS total, COUNT(*)::int AS count
       FROM sales WHERE created_at >= $1 AND created_at < $2 AND voided_at IS NULL`,
      window
    ),
    pool.query(
      `SELECT method, SUM(amount)::float8 AS total
       FROM (
         SELECT method, amount, created_at FROM payments
         UNION ALL
         SELECT payment_method AS method, total AS amount, created_at
         FROM sales WHERE voided_at IS NULL
       ) x
       WHERE created_at >= $1 AND created_at < $2
       GROUP BY method
       ORDER BY total DESC`,
      window
    ),
    pool.query(
      `SELECT si.product_id AS "productId",
              si.name,
              SUM(si.quantity)::int AS "unitsSold",
              SUM(si.quantity * si.unit_price)::float8 AS revenue
       FROM sale_items si
       JOIN sales s ON s.id = si.sale_id
       WHERE s.created_at >= $1 AND s.created_at < $2 AND s.voided_at IS NULL
       GROUP BY si.product_id, si.name
       ORDER BY "unitsSold" DESC, revenue DESC
       LIMIT 10`,
      window
    ),
    pool.query(
      `SELECT COALESCE(u.name, 'Unassigned') AS technician,
              COUNT(*)::int AS received,
              COUNT(*) FILTER (WHERE t.status IN ('repaired', 'collected'))::int AS completed
       FROM tickets t
       LEFT JOIN users u ON u.id = t.technician_id
       WHERE t.date_in >= $1 AND t.date_in < $2
       GROUP BY u.id, u.name
       ORDER BY received DESC`,
      window
    ),
  ]);

  res.json({
    range: { from, to },
    summary: {
      repairsIncome: pay.rows[0].total,
      salesIncome: sal.rows[0].total,
      totalIncome: round2(pay.rows[0].total + sal.rows[0].total),
      paymentsCount: pay.rows[0].count,
      salesCount: sal.rows[0].count,
    },
    byMethod: methods.rows,
    topProducts: top.rows,
    technicians: techs.rows,
  });
};