import "dotenv/config";
import bcrypt from "bcrypt";
import { pool } from "../src/db/pool";

async function seed() {
  const name = process.env.SEED_OWNER_NAME || "Shop Owner";
  const email = process.env.SEED_OWNER_EMAIL;
  const password = process.env.SEED_OWNER_PASSWORD;
  if (!email || !password) {
    throw new Error("Set SEED_OWNER_EMAIL and SEED_OWNER_PASSWORD in .env");
  }

  const hash = await bcrypt.hash(password, 12);
  await pool.query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, 'owner')
     ON CONFLICT (email) DO NOTHING`,
    [name, email.toLowerCase(), hash]
  );
  console.log("Owner account ready:", email);
}

seed()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());