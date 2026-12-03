import app from "./app";
import { env } from "./config/env";

app.listen(env.port, () => {
  console.log(`RepairDesk API running on http://localhost:${env.port}`);
});