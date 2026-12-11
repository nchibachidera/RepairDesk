import express from "express";
import cors from "cors";
import helmet from "helmet";
import { env } from "./config/env";
import { pool } from "./db/pool";
import { apiLimiter } from "./middleware/rateLimit";
import authRoutes from "./routes/auth.routes";
import customerRoutes from "./routes/customers.routes";
import ticketRoutes from "./routes/tickets.routes";
import productRoutes from "./routes/products.routes";
import salesRoutes from "./routes/sales.routes";
import usersRoutes from "./routes/users.routes";
import settingsRoutes from "./routes/settings.routes";
import auditRoutes from "./routes/audit.routes";
import reportsRoutes from "./routes/reports.routes";
import { errorHandler, notFound } from "./middleware/errorHandler";

const app = express();

app.use(helmet());
app.use(cors({ origin: env.corsOrigin }));
app.use(express.json({ limit: "100kb" }));

app.get("/health", async (_req, res) => {
  await pool.query("SELECT 1");
  res.json({ status: "ok", database: "connected" });
});

app.use("/api", apiLimiter);

app.use("/api/auth", authRoutes);
app.use("/api/customers", customerRoutes);
app.use("/api/tickets", ticketRoutes);
app.use("/api/products", productRoutes);
app.use("/api/sales", salesRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/audit-logs", auditRoutes);
app.use("/api", reportsRoutes); // /api/dashboard and /api/reports

app.use(notFound);
app.use(errorHandler);

export default app;